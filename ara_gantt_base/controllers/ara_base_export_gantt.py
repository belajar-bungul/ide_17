# -*- coding: utf-8 -*-

import json

from odoo.addons.web.controllers.export import ExcelExport
from odoo import http, _
from odoo.http import request, content_disposition


class BaseGanttExportBase(ExcelExport):

    @http.route('/web/ganttbase/export/xlsx', type='http', auth="user")
    def ara_gantt_base_export_excel(self, ara_fields, ara_model_name, ara_domain, ara_context):
        file_name = self.ara_get_export_file_name()
        ara_domain = self.ara_validate_domain(ara_domain)
        ara_fields = json.loads(ara_fields)
        ara_context = json.loads(ara_context)
        ara_export_data = []

        ara_model_data = request.env[ara_model_name].with_context(ara_context).search(ara_domain)
        for ara_data in ara_model_data:
            ara_row_list = []
            for ara_export_field in ara_fields:
                if ara_data._fields[ara_export_field].type == 'many2one':
                    ara_column_data = False
                    if ara_data[ara_export_field].id:
                        ara_column_data = str(ara_data[ara_export_field].id) + ',' + ara_data[ara_export_field].display_name
                    ara_row_list.append(ara_column_data)
                else:
                    ara_row_list.append(ara_data[ara_export_field])
            ara_export_data.append(ara_row_list)
        response_data = self.from_data(ara_fields, ara_export_data)
        return request.make_response(response_data,
                                     headers=[('Content-Disposition',
                                               content_disposition(self.filename(file_name.get(ara_model_name)))),
                                              ('Content-Type', self.content_type)])

    def ara_get_export_file_name(self):
        """
        Function to return export file name.
        :return:
        """
        return {
            'hr.leave': _('Time Off'),
            'mrp.production': _('Manufacturing Orders'),
            'mrp.workorder': _('Work Orders')
        }

    def ara_validate_domain(self, ara_domain):
        if not ara_domain:
            return []
        else:
            ara_domain_list = json.loads(ara_domain)
            ara_return_list = []
            for ara_list in ara_domain_list:
                if type(ara_list) is list:
                    ara_return_list.append(tuple(ara_list))
                else:
                    ara_return_list.append(ara_list)
            return ara_return_list
