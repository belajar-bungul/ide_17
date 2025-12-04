from odoo import api, fields, models
from datetime import timedelta


class araHrLeave(models.Model):
    _inherit = 'hr.leave'

    def action_validate(self):
        result = super(araHrLeave, self).action_validate()
        for rec in self:
            # Check if the leave is approved then increase the project task between the leave dates for the employee.
            if rec.state == 'validate':
                user_task = self.env['project.task'].search(
                    ['&', '|', '&', ('ara_start_datetime', '<=', rec.request_date_from),
                     ('ara_end_datetime', '>=', rec.request_date_from),
                     '&', ('ara_start_datetime', '<=', rec.request_date_to),
                     ('ara_end_datetime', '>=', rec.request_date_to),
                     ('user_ids', '=', rec.user_id.id)
                     ])

                for task in user_task:
                    task.ara_end_datetime += timedelta(days=int(rec.number_of_days))

        return result
