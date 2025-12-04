# -*- coding: utf-8 -*-

from odoo import api, fields, models


class KsResConfigSettings(models.TransientModel):
    _inherit = 'res.config.settings'

    ara_gantt_theme = fields.Selection([('dhtmlxgantt_terrace.css', 'Default'),
                                       ('dhtmlxgantt_skyblue.css', 'Sky Blue'),
                                       ('dhtmlxgantt_meadow.css', 'Meadow'),
                                       ('dhtmlxgantt_broadway.css', 'Broadway'),
                                       ('dhtmlxgantt_material.css', 'Material'),
                                       ('dhtmlxgantt_contrast_white.css', 'Contrast White'),
                                       ('dhtmlxgantt_contrast_black.css', 'Contrast Black'),
                                       ], default='dhtmlxgantt_terrace.css', string='Gantt View Theme', required=True,
                                      config_parameter='ara_gantt_base.selected_theme')

    ara_gantt_rtl = fields.Boolean(string='Enable RTL', config_parameter='ara_gantt_base.ara_gantt_rtl',
                                  default=False)

    @api.model
    def ara_gantt_view_theme(self):
        ara_gantt_selected_theme = self.env['ir.config_parameter'].sudo().search(
            [('key', '=', 'ara_gantt_base.selected_theme')], limit=1)

        ara_gantt_enable_rtl = self.env['ir.config_parameter'].sudo().search(
            [('key', '=', 'ara_gantt_base.ara_gantt_rtl')], limit=1)

        return {'ara_gantt_view_theme': ara_gantt_selected_theme.value,
                'ara_gantt_rtl': ara_gantt_enable_rtl.value,
                }
