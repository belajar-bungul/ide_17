from odoo import models, fields, _
import xlrd
import tempfile
import binascii
import datetime
import logging
import json
import dateutil.parser
import pandas as pd
from odoo.exceptions import ValidationError

_logger = logging.getLogger(__name__)


class araGanttViewImport(models.TransientModel):
    _name = 'ara.gantt.import.wizard'
    _description = 'ara Project Import Wizard'

    ara_file_type = fields.Selection([('xlsx', 'Excel'), ('json', 'JSON')], string='File Type', default='xlsx',
                                     required=True)
    ara_file = fields.Binary(string='Upload File', required=True)

    def ara_action_import(self):
        if self.ara_file_type == 'xlsx':
            self.ara_import_xlsx_file()
        elif self.ara_file_type == 'json':
            self.ara_import_json_file()

        return {
            'type': 'ir.actions.client',
            'tag': 'reload',
        }

    def ara_import_xlsx_file(self):
        # Read xlsx file.
        fp = tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx")
        fp.write(binascii.a2b_base64(self.ara_file))
        fp.seek(0)
        try:
            df = pd.read_excel(fp.name, engine='openpyxl')
            # workbook = xlrd.open_workbook(fp.name)
            # sheet = workbook.sheet_by_index(0)
        except Exception as e:
            raise ValidationError(
                _("File can't be read please upload correct file"))
        df = df.astype(str)
        values = {}
        column = df.columns.tolist()

        ara_sheet_columns = column
        ara_sheet_columns.remove('id')
        ara_sheet_columns.remove('ara_target_task_id')
        ara_sheet_columns.remove('ara_task_link_type')
        ara_project_dict = {}

        ara_project_task_obj = self.env['project.task'].sudo()
        updated_task_ids = {}

        # parsing xlsx data.
        for row_no in (range(df.shape[0])):
            row = list(df.iloc[row_no])
            ara_task_write_val = {}
            # read imported data rows and creates a dictionary/
            row_id = row.pop(0)
            if row[0] == 'False':
                continue
            row = row[:-2]
            for index, val in enumerate(ara_sheet_columns):
                # manage new project creation
                if val == 'project_id':
                    # check if duplicate project not created then created.
                    if row[index] not in ara_project_dict.keys():
                        # create new project.
                        project_name = row[index] + " " + \
                            str(datetime.datetime.now())
                        new_project_id = self.env['project.project'].sudo().create({
                            'name': project_name
                        })
                        # update project list info
                        ara_project_dict[row[index]] = new_project_id.id

                    # update dictionary for its project fields
                    ara_task_write_val[val] = ara_project_dict[row[index]]

                elif ara_project_task_obj._fields[val].type in ['char', 'selection']:
                    ara_task_write_val[val] = row[index]
                elif ara_project_task_obj._fields[val].type == 'many2one':
                    ara_task_write_val[val] = self.ara_valid_manny_to_one_data(
                        ara_project_task_obj._fields[val].comodel_name, row[index])
                elif ara_project_task_obj._fields[val].type in ['datetime', 'date']:
                    if row[index]:
                        try:
                            # ara_task_write_val[val] = fields.Datetime.from_string(datetime.datetime.strftime(datetime.datetime.strptime(row[index],'%Y-%m-%d %H:%M:%S'), '%Y-%m-%d %H:%M:%S'))
                            ara_task_write_val[val] = pd.to_datetime(
                                row[index]).to_pydatetime()

                        except:
                            ara_task_write_val[val] = False
                    else:
                        ara_task_write_val[val] = False
                elif ara_project_task_obj._fields[val].type == 'boolean':
                    if row[index] == "False":
                        ara_task_write_val[val] = False
                    else:
                        ara_task_write_val[val] = True

                else:
                    _logger.warning(
                        _("%s field type can't imported since it is not supported" % ara_project_task_obj._fields[
                            val].type))
            created_task = ara_project_task_obj.create(ara_task_write_val)
            updated_task_ids[int(row_id)] = created_task.id

        df.dropna(subset=['ara_target_task_id',
                  'ara_task_link_type'], how='all', inplace=True)
        grouped = df.groupby('id').agg({
            'ara_target_task_id': list,
            'ara_task_link_type': list
        }).reset_index()

        for index, row in grouped.iterrows():
            id_val = int(row['id'])
            target_task_ids = row['ara_target_task_id']
            task_link_types = row['ara_task_link_type']

            if target_task_ids != ['nan'] and task_link_types != ['nan']:
                for i in range(len(target_task_ids)):
                    self.env['ara.task.link'].sudo().create({
                        'ara_source_task_id': updated_task_ids[id_val],
                        'ara_target_task_id': updated_task_ids[int(float(target_task_ids[i]))],
                        'ara_task_link_type': str(int(float(task_link_types[i]))),
                    })

    def ara_import_json_file(self):
        fp = tempfile.NamedTemporaryFile(delete=False, suffix=".json")
        fp.write(binascii.a2b_base64(self.ara_file))
        fp.seek(0)
        try:
            parsed_data = json.load(fp)
        except Exception as e:
            raise ValidationError(
                _("File can't be read please upload correct file"))

        if parsed_data['config'] and parsed_data['config']['ara_gantt_task_data'] and \
                parsed_data['config']['ara_gantt_task_data']['data']:
            task_data = parsed_data['config']['ara_gantt_task_data']['data']
            ara_project_task_obj = self.env['project.task'].sudo()
            ara_project_dict = {}
            filtered_task_data = [rec if rec['type'] !=
                                  'project' else None for rec in task_data]
            link_task_data = [eval(rec['ara_task_link_ids'])
                              for rec in task_data if 'ara_task_link_ids' in rec and rec['ara_task_link_ids'] != '[]']
            updated_task_ids = {}

            for task in filtered_task_data:
                ara_task_write_val = {}
                if task:
                    for key, value in self.ara_gantt_field_mapping().items():
                        if value == 'project_id':
                            if task[key] and task[key][1] and task[key][1] not in ara_project_dict.keys():
                                project_name = task[key][1] + \
                                    " " + str(datetime.datetime.now())
                                new_project_id = self.env['project.project'].sudo().create({
                                    'name': project_name
                                })
                                # update project list info
                                ara_project_dict[task[key]
                                                 [1]] = new_project_id.id
                            # update task dict for new project.
                            if task[key]:
                                ara_task_write_val[value] = ara_project_dict[task[key][1]]

                        elif ara_project_task_obj._fields[value].type in ['char', 'selection']:
                            ara_task_write_val[value] = task.get(key)

                        elif ara_project_task_obj._fields[value].type == 'many2one':
                            # need to check if value is available or not.
                            ara_task_write_val[value] = self.ara_valid_manny_to_one_data(
                                ara_project_task_obj._fields[value].comodel_name, task[key][1]) if task.get(key) and \
                                task[key][
                                1] else False
                        elif ara_project_task_obj._fields[value].type in ['datetime', 'date']:
                            if task[key]:
                                # ara_task_write_val[value] = dateutil.parser.parse(task[key])
                                ara_task_write_val[value] = fields.Datetime.from_string(datetime.datetime.strftime(datetime.datetime.strptime(
                                    (str(dateutil.parser.parse(task[key])).split("+")[0]).split('.')[0], '%Y-%m-%d %H:%M:%S'), '%Y-%m-%d %H:%M:%S'))

                        elif ara_project_task_obj._fields[value].type == 'boolean':
                            ara_task_write_val[value] = bool(task.get(key))
                        else:
                            _logger.warning(
                                _("%s field type can't imported since it is not supported" %
                                  ara_project_task_obj._fields[
                                      value].type))
                    created_task = ara_project_task_obj.create(
                        ara_task_write_val)
                    updated_task_ids[task['id']] = created_task.id

            for task_linara in link_task_data:
                for link in task_linara:
                    try:
                        source_id = updated_task_ids[link['source']]
                        target_id = updated_task_ids[link['target']]
                    except KeyError:
                        source_id = updated_task_ids.get(
                            'task_' + str(link['source']))
                        target_id = updated_task_ids.get(
                            'task_' + str(link['target']))

                    self.env['ara.task.link'].sudo().create({
                        'ara_source_task_id': source_id,
                        'ara_target_task_id': target_id,
                        'ara_task_link_type': link['type'],
                        'ara_lag_days': link['lag']
                    })

        else:
            _logger.info(
                _('Required data not found in the json file, please upload correct json file.'))

    def ara_gantt_field_mapping(self):
        return {
            'text': 'name',
            'mark_as_important': 'priority',
            'project_id': 'project_id',
            'ara_owner_task': 'user_ids',
            'partner_id': 'partner_id',
            # 'company_id': 'company_id',
            'ara_deadline_tooltip': 'date_deadline',
            'unscheduled': 'ara_task_unschedule',
            'type': 'ara_task_type',
            'ara_enable_task_duration': 'ara_enable_task_duration',
            'start_date': 'ara_start_datetime',
            'end_date': 'ara_end_datetime',
            'ara_schedule_mode': 'ara_schedule_mode',
            'constraint_type': 'ara_constraint_task_type',
            'constraint_date': 'ara_constraint_task_date',
            'stage_id': 'stage_id',
            'planned_hours': 'planned_hours',
        }

    def ara_valid_manny_to_one_data(self, comodel, value):
        """
        Function to check if data is available then return its id otherwise return false.
        :param comodel:
        :param id:
        :return:
        """
        ara_domain = []
        # Create domain to search the records.
        if self.env[comodel].sudo()._fields['name']:
            ara_domain.append(('name', '=', value))
        else:
            ara_domain.append(('display_name', '=', value))

        ara_res = self.env[comodel].sudo().search(ara_domain, limit=1)
        if ara_res:
            return ara_res.id
        else:
            return False
