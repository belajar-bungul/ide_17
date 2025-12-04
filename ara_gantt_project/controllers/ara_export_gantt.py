# -*- coding: utf-8 -*-

from odoo.addons.web.controllers.export import ExcelExport
from odoo import http
from odoo.http import request, content_disposition


class araGanttExport(ExcelExport):
    @http.route('/web/aragantt/export/xlsx/', type='http', auth="user")
    def ara_gantt_export_excel(self, project_id):
        ara_fields = self.ara_gantt_export_field()
        ara_export_data = []

        # Check if project id is not available.
        if project_id != 'false':
            project_id = [project_id]
        else:
            project_id = [project.id for project in request.env['project.project'].search([])]

        for ara_project in project_id:
            ara_task_data = request.env['project.task'].search([('project_id', '=', int(ara_project))])
            for ara_task in ara_task_data:
                ara_row_list = []
                for ara_export_field in ara_fields:
                    if ara_task._fields.get(ara_export_field) and ara_task._fields.get(ara_export_field).type == 'many2one':
                        ara_row_list.append(ara_task[ara_export_field].display_name)
                    elif ara_task._fields.get(ara_export_field):
                        ara_row_list.append(ara_task[ara_export_field])
                if ara_task.ara_task_link_ids:
                    for index, item in enumerate(ara_task.ara_task_link_ids):
                        if index !=0:
                            ara_row = [ara_row_list[0],False,False,False,False,False,False,False,False,False,False,False,False,False,False]
                            ara_row.append(item.ara_target_task_id.id)
                            ara_row.append(item.ara_task_link_type)
                            ara_export_data.append(ara_row)
                        else:
                            ara_row_list.append(item.ara_target_task_id.id)
                            ara_row_list.append(item.ara_task_link_type)
                            ara_export_data.append(ara_row_list)
                else:
                    ara_export_data.append(ara_row_list)
        ara_fields.append('ara_target_task_id')
        ara_fields.append('ara_task_link_type')
        response_data = self.from_data(ara_fields, ara_export_data)
        return request.make_response(response_data,
                                     headers=[('Content-Disposition',
                                               content_disposition(self.filename('project_project'))),
                                              ('Content-Type', self.content_type)])

    def ara_gantt_export_field(self):
        return [
            'id',
            'name',
            'priority',
            'project_id',
            # 'user_id',
            'partner_id',
            # 'company_id',
            'stage_id',
            'date_deadline',
            'ara_task_unschedule',
            'ara_task_type',
            'ara_enable_task_duration',
            'ara_start_datetime',
            'ara_end_datetime',
            'ara_schedule_mode',
            'ara_constraint_task_type',
            'ara_constraint_task_date'
        ]

