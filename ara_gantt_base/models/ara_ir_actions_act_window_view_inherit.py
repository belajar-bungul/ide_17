from odoo import fields, models


class KsActWindowView(models.Model):
    _inherit = 'ir.actions.act_window.view'

    view_mode = fields.Selection(selection_add=[('ara_gantt', "Gantt")], ondelete={'ara_gantt': 'cascade'})
