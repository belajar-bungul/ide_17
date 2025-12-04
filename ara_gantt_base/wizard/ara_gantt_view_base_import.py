from odoo import models, fields, _
import xlrd
import tempfile
import binascii
import datetime
import logging
import json
import dateutil.parser
import pandas as pd
from odoo.exceptions import ValidationError, UserError

_logger = logging.getLogger(__name__)


class araGanttViewBaseImport(models.TransientModel):
    _name = 'ara.gantt.base.import.wizard'
    _description = 'Gantt View Import'

    ara_file_type = fields.Selection([('xlsx', 'Excel'), ('json', 'JSON')], string='File Type', default='xlsx',
                                    required=True)
    ara_file = fields.Binary(string='Upload File', required=True)

    def ara_import_xlsx_file(self, ara_model):
        # Read xlsx file.
        fp = tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx")
        fp.write(binascii.a2b_base64(self.ara_file))
        fp.seek(0)
        try:
            df = pd.read_excel(fp.name, engine='openpyxl')
            # workbook = xlrd.open_workbook(fp.name)
            # sheet = workbook.sheet_by_index(0)
        except Exception as e:
            raise ValidationError(_("File can't be read please upload correct file"))

        # df = df.astype(str)
        values = {}
        column = df.columns.tolist()

        ara_sheet_columns = column
        ara_model_obj = self.env[ara_model].sudo()

        # parsing xlsx data.
        for row_no in (range(df.shape[0])):
            row = list(df.iloc[row_no])
            ara_model_write_val = {}
            # read imported data rows and creates a dictionary/
            for index, val in enumerate(ara_sheet_columns):
                # Check if the field is not available in the model.
                if not ara_model_obj._fields.get(val):
                    raise UserError(_('%s is not present in the %s model' % (val, ara_model)))
                if ara_model_obj._fields[val].type in ['char', 'selection', 'float', 'integer']:
                    if val == 'name' and ara_model_obj._fields[val].type == 'char':
                        ara_model_write_val[val] = row[index] + '_copy'
                    else:
                        ara_model_write_val[val] = row[index]
                elif ara_model_obj._fields[val].type == 'many2one':
                    ara_model_write_val[val] = self.ara_valid_many_to_one_data(
                        ara_model_obj._fields[val].comodel_name, row[index])
                elif ara_model_obj._fields[val].type in ['datetime', 'date']:
                    if row[index]:
                        ara_model_write_val[val] = pd.to_datetime(row[index]).to_pydatetime()
                    else:
                        if row[index] == "False":
                            ara_model_write_val[val] = False
                        else:
                            ara_model_write_val[val] = True

                elif ara_model_obj._fields[val].type == 'boolean':
                    ara_model_write_val[val] = bool(row[index])
                else:
                    _logger.warning(
                        _("%s field type can't imported since it is not supported" % ara_model_obj._fields[
                            val].type))
            try:
                ara_model_obj.create(ara_model_write_val)
            except Exception as e:
                if e.args and e.args[0]:
                    error_msg = e.args[0]
                else:
                    error_msg = _('Some required fields are not available in the file.')
                raise UserError(error_msg)



    def ara_import_json_file(self, ara_model, ara_import_fields):
        fp = tempfile.NamedTemporaryFile(delete=False, suffix=".json")
        fp.write(binascii.a2b_base64(self.ara_file))
        fp.seek(0)
        try:
            parsed_data = json.load(fp)
        except Exception as e:
            raise ValidationError(_("File can't be read please upload correct file"))
        if parsed_data.get('config') and parsed_data.get('config').get('ara_gantt_task_data') and \
                parsed_data.get('config').get('ara_gantt_task_data').get('data'):
            # create dictionary for model data.
            ara_model_data = parsed_data['config']['ara_gantt_task_data']['data']

            # project task object
            ara_model_obj = self.env[ara_model].sudo()

            for model_data in ara_model_data:
                ara_model_write_val = {}
                # check if model data is values and this record should not group by.
                if model_data and 'ara_group_lvl' not in model_data:
                    for field_import in ara_import_fields:
                        if not ara_model_obj._fields.get(field_import):
                            raise UserError(_('%s is not present in the %s model' % (field_import, ara_model)))
                        if ara_model_obj._fields[field_import].type in ['char', 'selection', 'float', 'integer']:
                            if field_import == 'name' and ara_model_obj._fields[field_import].type == 'char':
                                ara_model_write_val[field_import] = model_data.get(field_import) + '_copy'
                            else:
                                ara_model_write_val[field_import] = model_data.get(field_import)

                        elif ara_model_obj._fields[field_import].type == 'many2one':
                            # need to check if field_import is available or not.
                            ara_value = model_data[field_import] if model_data.get(field_import) else False
                            ara_model_write_val[field_import] = self.ara_valid_many_to_one_data(
                                ara_model_obj._fields[field_import].comodel_name, ara_value)
                        elif ara_model_obj._fields[field_import].type in ['datetime', 'date']:
                            if model_data.get(field_import):
                                ara_model_write_val[field_import] = fields.Datetime.from_string(datetime.datetime.strftime(datetime.datetime.strptime((str(dateutil.parser.parse(model_data[field_import])).split("+")[0]).split('.')[0], '%Y-%m-%d %H:%M:%S'), '%Y-%m-%d %H:%M:%S'))
                        elif ara_model_obj._fields[field_import].type == 'boolean':
                            ara_model_write_val[field_import] = bool(model_data.get(field_import))
                        else:
                            _logger.warning(
                                _("%s field type can't imported since it is not supported" %
                                  ara_model_obj._fields[
                                      field_import].type))
                    try:
                        ara_model_obj.create(ara_model_write_val)
                    except Exception as e:
                        if e.args and e.args[0]:
                            error_msg = e.args[0]
                        else:
                            error_msg = _('Some required fields are not available in the file.')
                        raise UserError(error_msg)
        else:
            wrong_file_msg = _('Required data not found in the json file, please upload correct json file.')
            _logger.info(wrong_file_msg)
            raise UserError(wrong_file_msg)

    def ara_valid_many_to_one_data(self, comodel, value):
        """
        Function to check if data is available then return its id otherwise return false.
        :param comodel:
        :param value:
        :return:
        """

        if not value:
            return False
        # Create domain to search the records.
        if type(value) is list:
            if len(value) > 0:
                ara_domain = [('id', '=', value[0])]
            else:
                return False
        else:
            ara_id = int(value.split(',')[0])
            ara_domain = [('id', '=', ara_id)]

        ara_res = self.env[comodel].sudo().search(ara_domain, limit=1)

        if ara_res:
            return ara_res.id
        else:
            return False
