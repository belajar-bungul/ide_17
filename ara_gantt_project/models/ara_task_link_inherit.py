from odoo import fields, models, api, _
from odoo.exceptions import ValidationError


class araTaskLink(models.Model):
    _inherit = 'ara.task.link'

    ara_source_task_id = fields.Many2one(comodel_name='project.task', string="Source Task")
    ara_target_task_id = fields.Many2one(comodel_name='project.task', string='Target Task')
    ara_lag_days = fields.Integer(string="Lag Days")

    @api.onchange('ara_task_link_type')
    def ara_compute_target_task_domain(self):
        ara_task_ids = []
        if self.ara_source_task_id and self.ara_source_task_id.project_id:
            ara_project_id = self.ara_source_task_id.project_id.id
            ara_task_ids = self.env['project.task'].sudo().search([('project_id', '=', ara_project_id)]).ids
        return {
            'domain': {
                'ara_target_task_id': [('id', '=', ara_task_ids)],
            }
        }

    @api.constrains('ara_source_task_id', 'ara_target_task_id')
    def ara_task_link_constraint(self):
        for rec in self:
            if rec.ara_source_task_id.id == rec.ara_target_task_id.id:
                raise ValidationError(_("Can't create same link with same task."))
            if rec.ara_source_task_id.project_id.id != rec.ara_target_task_id.project_id.id:
                raise ValidationError(_("Can't create link with other project task."))
