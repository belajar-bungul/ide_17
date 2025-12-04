from odoo import api, exceptions, fields, models, _


class araGanttViewStage(models.Model):
    _inherit = 'project.task.type'
    ara_stage_color = fields.Char('Stage Color')
