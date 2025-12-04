from odoo import fields, models


class KsWeekDays(models.Model):
    _name = 'ara.week.days'
    _description = 'Week Days'
    _rec_name = 'ara_day_name'

    ara_day_no = fields.Integer()
    ara_day_name = fields.Char(string='Day')
