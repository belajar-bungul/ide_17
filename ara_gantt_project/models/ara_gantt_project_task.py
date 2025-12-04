from datetime import time, datetime, timedelta
import base64
import logging

from odoo import api, fields, models, _
from odoo.exceptions import ValidationError
from odoo.addons.base.models.ir_mail_server import MailDeliveryException
import json

_logger = logging.getLogger(__name__)


class araProjectTask(models.Model):
    _inherit = "project.task"

    def ara_convert_day_names_to_integers(self,day_names):

        day_name_to_int = {
            'Monday': 0,
            'Tuesday': 1,
            'Wednesday': 2,
            'Thursday': 3,
            'Friday': 4,
            'Saturday': 5,
            'Sunday': 6
        }


        day_integers = [day_name_to_int.get(day_name) for day_name in day_names]
        return day_integers

    def ara_calculate_end_date(self, ara_task_duration, end_date, weekdays):
        if end_date.weekday() in weekdays:
            ara_task_duration += 1
        while ara_task_duration > 0:
            end_date += timedelta(days=1)
            if end_date.weekday() not in weekdays:
                ara_task_duration -= 1
        return end_date
            
        


    def ara_default_start_date(self):
        return fields.Datetime.to_string(datetime.combine(fields.Datetime.now(), datetime.min.time()))

    def ara_default_end_datetime(self):
        return fields.Datetime.to_string(datetime.combine(fields.Datetime.now() + timedelta(days=1), datetime.min.time()))

    ara_start_datetime = fields.Datetime("Start Date", required=True, default=ara_default_start_date)
    ara_end_datetime = fields.Datetime("End Date", required=True, default=ara_default_end_datetime)
    ara_color = fields.Char(string="Color", compute='ara_compute_color')
    ara_allow_subtask = fields.Boolean(related="project_id.allow_subtasks")
    planned_hours = fields.Float("Initially Planned Hours", tracking=True)
    ara_mark_important = fields.Boolean(string="Mark As Important", default=False, help="Mark as an important task")
    ara_work_duration = fields.Char(string="Duration", help="Working Duration in day Hours",
                                   compute='ara_compute_work_duration')
    ara_task_link_json = fields.Char(compute="ara_compute_json_data_task_link")
    ara_resource_hours_per_day = fields.Float(related='user_ids.employee_id.resource_calendar_id.hours_per_day')
    ara_resource_hours_available = fields.Char(compute='ara_compute_resource_hours_available')
    ara_task_link_ids = fields.One2many(
        comodel_name='ara.task.link',
        inverse_name='ara_source_task_id',
        string='ara_task_link_ids')

    ara_schedule_mode = fields.Selection(
        string='Schedule Mode',
        selection=[('auto', 'Auto'),
                   ('manual', 'Manual')],
        default="manual")

    ara_constraint_task_type = fields.Selection(
        string='Constraint Type',
        selection=[('asap', 'As Soon As Possible'),
                   ('alap', 'As Late As Possible'),
                   ('snet', 'Start No Earlier Than'),
                   ('snlt', 'Start No Late Than'),
                   ('fnet', 'Finish No Earlier Than'),
                   ('fnlt', 'Finish No Later Than'),
                   ('mso', 'Must Start On'),
                   ('mfo', 'Must Finish On'),
                   ],
        default="asap", required=True)

    ara_constraint_task_date = fields.Datetime(string="Constraint Date")
    ara_enable_task_duration = fields.Boolean(string="Enable Task Duration")
    ara_task_duration = fields.Integer(string="Duration")
    ara_task_unschedule = fields.Boolean(string="Unschedule", default=False)
    ara_task_type = fields.Selection(string='Task Type', selection=[('task', 'Task'), ('milestone', 'Milestone')],
                                    default='task', required=True)
    ara_user_ids = fields.Char(compute="ara_compute_ara_user_id", default=[])

    def ara_compute_ara_user_id(self):
        # lst = []
        for i in range(0,len(self)):
            ara_temp  = []
            if len(self[i].user_ids)>0:

                for x in range(0, len(self[i].user_ids)):
                    ara_temp.append([self[i].user_ids[x].id, self[i].user_ids[x].name])
                    self[i].ara_user_ids = ara_temp

                    # self[i].ara_user_ids.append(self[i].ara_user_ids)
            else:
                self[i].ara_user_ids = ara_temp


    # @api.onchange('user_ids')
    # def ara_user_idd(self):
    #     for i in self:
    #         self.user_ids = [(6,0,[self.user_ids.id])]

    @api.depends('stage_id')
    def ara_compute_color(self):
        for ara_task in self:
            if ara_task.stage_id and ara_task.stage_id.ara_stage_color:
                ara_task.ara_color = ara_task.stage_id.ara_stage_color
            else:
                ara_task.ara_color = '#7C7BAD'

    @api.onchange('ara_start_datetime', 'ara_end_datetime', 'ara_work_duration')
    def ara_compute_work_duration(self):
        for rec in self:
            rec.ara_work_duration = 0
            if rec.ara_end_datetime and rec.ara_start_datetime and rec.ara_task_type != 'milestone':
                if (rec.ara_end_datetime - rec.ara_start_datetime).days == 0:
                    rec.ara_work_duration = str(rec.ara_end_datetime - rec.ara_start_datetime) + " hours"
                else:
                    rec.ara_work_duration = str(rec.ara_end_datetime - rec.ara_start_datetime)
            if rec.ara_start_datetime and rec.ara_task_type == 'milestone':
                rec.ara_end_datetime = rec.ara_start_datetime

    def ara_compute_json_data_task_link(self):
        for rec in self:
            ara_task_link_json = []
            for task_link in rec.ara_task_link_ids:
                ara_task_link_json.append(
                    {
                        'id': task_link.id,
                        'source': task_link.ara_source_task_id.id,
                        'target': task_link.ara_target_task_id.id,
                        'type': task_link.ara_task_link_type,
                        'lag':task_link.ara_lag_days*24

                    }
                )
            rec.ara_task_link_json = json.dumps(ara_task_link_json)

    # @api.constrains('user_ids')
    # def ara_user_ids(self):
    #     for i in self:
    #         if self.user_ids:
    #             for x in range(0, len(self.user_ids)):
    #                 self.user_ids = [self.user_ids[x].id, self.user_ids[x].name]

    @api.model
    def create(self, values):
        res = super(araProjectTask, self).create(values)

        # Update task end datetime if task duration is enabled.
        if res.ara_task_duration and res.ara_enable_task_duration:
            ids = self.project_id.ara_days_off_selection.ids
            if ids:
                self.env.cr.execute('SELECT ara_day_name FROM ara_week_days WHERE id IN %s', (tuple(ids),))
                records = self.env.cr.dictfetchall()
                ara_day_names = [record['ara_day_name'] for record in records]
                day_integers = self.ara_convert_day_names_to_integers(ara_day_names)
                self.ara_end_datetime = self.ara_calculate_end_date(self.ara_task_duration, self.ara_start_datetime,
                                                                 day_integers)
            else:
                res.ara_end_datetime = res.ara_start_datetime + timedelta(days=res.ara_task_duration)

        # if the task is in the auto mode and constraint type is 'asap' then needs to change its date.
        if values.get('ara_schedule_mode') == 'auto' and values.get('ara_constraint_task_type') in ['asap', 'alap']:
            self.ara_auto_schedule_mode()
        self.ara_validate_constraint()

        # send email if task is assigned to the user.
        if 'user_ids' in values:
            res.ara_send_email_task_assigned()
        return res

    def write(self, values):
        res = super(araProjectTask, self).write(values)
        for rec in self:
            if rec.ara_schedule_mode == 'auto' and rec.ara_constraint_task_type in ['asap', 'alap']:
                for ara_record in rec.ara_task_link_ids:
                    ara_record.ara_target_task_id.ara_auto_schedule_mode()
            elif rec.ara_start_datetime or rec.ara_end_datetime or rec.ara_task_link_ids:
                # if dates or task link changed from backend then rescheduled its dependent task.
                for record in rec.ara_task_link_ids:
                    if record.ara_target_task_id.ara_schedule_mode == 'auto' and \
                            record.ara_target_task_id.ara_constraint_task_type == 'asap':
                        record.ara_target_task_id.ara_auto_schedule_mode()

            if rec.ara_constraint_task_type or rec.ara_constraint_task_date:
                rec.ara_validate_constraint()

            # No need to calculate end date if only start datetime is changed.
            if (rec.ara_task_duration or rec.ara_task_duration == 0) and rec.ara_enable_task_duration \
                    and not rec.ara_start_datetime:
                rec.ara_end_datetime = rec.ara_start_datetime + timedelta(days=rec.ara_task_duration)

            # send email if task is assigned to the user.
            # if 'user_id' in rec:
            #     rec.ara_send_email_task_assigned()
        return res

    def ara_validate_constraint(self):
        """
        Function to validate task constraint violation with task start date, end date and constraint date.
        """

        # for constraint type 'Start no earlier than' - the task should start on the constraint date or after it.
        if self.ara_constraint_task_type == 'snet' and not self.ara_constraint_task_date <= self.ara_start_datetime:
            raise ValidationError(_("Task should be start on the constraint date or after it."))

        # for constraint type 'Start no later than' – the task should start on the constraint date or before it.
        if self.ara_constraint_task_type == 'snlt' and not self.ara_constraint_task_date >= self.ara_start_datetime:
            raise ValidationError(_("Task should be start on the constraint date or before it."))

        # for constraint type 'Finish no earlier than' – the task should end on the constraint date or after it.
        if self.ara_constraint_task_type == 'fnet' and not self.ara_constraint_task_date <= self.ara_end_datetime:
            raise ValidationError(_("Task should be finish on the constraint date or after it."))

        # for constraint type 'Finish no later than' - the task should end on the constraint date or before it.
        if self.ara_constraint_task_type == 'fnlt' and not self.ara_constraint_task_date >= self.ara_end_datetime:
            raise ValidationError(_("Task should be finish on the constraint date or before it."))

        # for constraint type 'Must start on' – the task should start exactly on the constraint date.
        if self.ara_constraint_task_type == 'mso' and self.ara_constraint_task_date != self.ara_start_datetime:
            raise ValidationError(_("Task should start exactly on the constraint date."))

        # for constraint type 'Must finish on' – the task should start exactly on the constraint date.
        if self.ara_constraint_task_type == 'mfo' and self.ara_constraint_task_date != self.ara_end_datetime:
            raise ValidationError(_("Task should finish exactly on the constraint date."))

    def ara_auto_schedule_mode(self):
        """
        Function to calculate task start and end date for schedule task.
        :return:
        """
        if self.ara_schedule_mode == 'auto':
            task_link = self.env['ara.task.link'].search([('ara_target_task_id', '=', self.id),
                                                         ('ara_source_task_id.project_id', '=', self.project_id.id)])
            # find the if task is not linked with other task if not linked then change start date with the
            # project start date
            if not task_link:
                ara_duration = self.ara_end_datetime - self.ara_start_datetime
                if self.ara_constraint_task_type == 'asap':
                    if self.project_id.ara_project_start < self.ara_start_datetime:
                        self.ara_start_datetime = self.project_id.ara_project_start
                        self.ara_end_datetime = self.project_id.ara_project_start + ara_duration
                    else:
                        self.ara_end_datetime = self.project_id.ara_project_start + ara_duration
                        self.ara_start_datetime = self.project_id.ara_project_start

                if self.ara_constraint_task_type == 'alap':
                    ara_closest_task = False
                    for rec in self.ara_task_link_ids:
                        if rec.ara_source_task_id.id == self.id:
                            if not ara_closest_task or ara_closest_task > rec.ara_target_task_id.ara_start_datetime:
                                ara_closest_task = rec.ara_target_task_id.ara_start_datetime

                    if ara_closest_task:
                        self.ara_end_datetime = ara_closest_task
                        self.ara_start_datetime = self.ara_end_datetime - ara_duration
                    # self.ara_start_datetime = self.project_id.ara_project_end
                    # self.ara_end_datetime = self.project_id.ara_project_end + ara_duration

            # Current task is attached with other task (Finish to start) as target.
            if len(task_link) == 1 and task_link.ara_task_link_type == "0":
                ara_duration = self.ara_end_datetime - self.ara_start_datetime
                if task_link.ara_source_task_id.ara_end_datetime < self.ara_start_datetime:
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_end_datetime
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_end_datetime + ara_duration

                else:
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_end_datetime + ara_duration
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_end_datetime

            # Current task is attached with other task (Start to start) as target.
            if len(task_link) == 1 and task_link.ara_task_link_type == "1":
                ara_duration = self.ara_end_datetime - self.ara_start_datetime
                if task_link.ara_source_task_id.ara_start_datetime < self.ara_start_datetime:
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_start_datetime
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_start_datetime + ara_duration
                else:
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_start_datetime + ara_duration
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_start_datetime

            # Current task is attached with other task (Finish to finish) as target.
            if len(task_link) == 1 and task_link.ara_task_link_type == "2":
                ara_duration = self.ara_end_datetime - self.ara_start_datetime
                if task_link.ara_source_task_id.ara_end_datetime < self.ara_start_datetime:
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_end_datetime - ara_duration
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_end_datetime
                else:
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_end_datetime
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_end_datetime - ara_duration

            # Current task is attached with other task (Start to finish) as target.
            if len(task_link) == 1 and task_link.ara_task_link_type == "3":
                ara_duration = self.ara_end_datetime - self.ara_start_datetime
                if task_link.ara_source_task_id.ara_start_datetime < self.ara_end_datetime:
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_start_datetime - ara_duration
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_start_datetime
                else:
                    self.ara_end_datetime = task_link.ara_source_task_id.ara_start_datetime
                    self.ara_start_datetime = task_link.ara_source_task_id.ara_start_datetime - ara_duration

        for rec in self.ara_task_link_ids:
            if rec.ara_target_task_id.ara_schedule_mode == 'auto':
                rec.ara_target_task_id.ara_auto_schedule_mode()

    @api.constrains('ara_start_datetime', 'ara_end_datetime')
    def _validate_task_date(self):
        """
        Function to validation end date should not be smaller then the start date.
        """
        for rec in self:
            if rec.ara_end_datetime < rec.ara_start_datetime and rec.ara_task_type != 'milestone':
                raise ValidationError(_("Task end date cannot be smaller then the start date."))

    def get_report(self):
        data = {
            'model': self._name,
            'ids': self.ids,
        }

        return self.env.ref('ara_gantt_view_project.ara_gantt_task_report').report_action(self, data=data)

    def ara_action_send_email_task(self):
        if not self.project_id.ara_mail_timesheet_user:
            raise ValidationError(_("Please select the user before sending the mail from project setting"))
        template_obj = self.env['mail.mail']
        message_body = _("Hi %s, Timesheet report for task %s is attached please check it.") % \
                       (self.project_id.ara_mail_timesheet_user.name, self.name)

        template_data = {
            'subject': _('Task Progress'),
            'body_html': message_body,
            'email_from': self.env.user.email,
            'email_to': self.project_id.ara_mail_timesheet_user.email
        }
        template_id = template_obj.sudo().create(template_data)
        self.ara_fetch_timesheet_report(template_id)
        notification = {
            'type': 'ir.actions.client',
            'tag': 'display_notification',
        }
        try:
            template_id.sudo().send(raise_exception=True)
            notification['params'] = {
                'message': _('Email send successfully'),
                'sticky': False,
            }

        except MailDeliveryException as error:
            notification['params'] = {
                'message': _('Error when sending mail: %s') % (error.args[0]),
                'sticky': True,
            }

        return notification

    def ara_fetch_timesheet_report(self, mail_template):
        """
        Function to create timesheet pdf report and attached the report to mail.
        :param mail_template: mail model object
        """
        self.ensure_one()
        report_template = self.env.ref('ara_gantt_view_project.action_report_gantt_task_timesheet')
        report_name = self.name + _(' timesheet.pdf')

        # report data and its format
        result, format = report_template._render_qweb_pdf(report_template,[self.id])
        result = base64.b64encode(result)

        attachment_ids = []
        attachment_obj = self.env['ir.attachment'].sudo()

        attachment_data = {
            'name': report_name,
            'datas': result,
            'type': 'binary',
            'res_model': 'mail.message',
            'res_id': mail_template.id,
        }

        attachment_ids.append((4, attachment_obj.create(attachment_data).id))
        if attachment_ids:
            mail_template.sudo().write({'attachment_ids': attachment_ids})

    @api.onchange('ara_task_duration','project_id')
    def ara_compute_task_duration(self):
        for rec in self:
            if rec.ara_start_datetime:
                if not rec.ara_task_duration:
                    rec.ara_task_duration = 0
                ids=rec.project_id.ara_days_off_selection.ids
                if ids:
                    self.env.cr.execute('SELECT ara_day_name FROM ara_week_days WHERE id IN %s', (tuple(ids),))
                    records = self.env.cr.dictfetchall()
                    ara_day_names = [record['ara_day_name'] for record in records]
                    day_integers = self.ara_convert_day_names_to_integers(ara_day_names)
                    rec.ara_end_datetime = self.ara_calculate_end_date(rec.ara_task_duration,rec.ara_start_datetime, day_integers)
                else:
                    rec.ara_end_datetime = rec.ara_start_datetime + timedelta(days=rec.ara_task_duration)

    @api.onchange('ara_start_datetime', 'ara_enable_task_duration')
    def ara_calculate_task_duration(self):
        for rec in self:
            rec.ara_task_duration = 0
            if rec.ara_end_datetime and rec.ara_start_datetime:
                rec.ara_task_duration = (rec.ara_end_datetime - rec.ara_start_datetime).days

    def ara_compute_resource_hours_available(self):
        for rec in self:
            resource_availability = {}
            if rec.user_ids and rec.user_ids.employee_id and rec.user_ids.employee_id.resource_calendar_id:
                for i in range(0, len(rec.user_ids)):
                    ara_working_calendar = rec.user_ids[i].employee_id.resource_calendar_id
                for ara_avail_hours in ara_working_calendar.attendance_ids:
                    # Check for Sunday
                    if int(ara_avail_hours.dayofweek) == 6 and not resource_availability.get(0):
                        resource_availability[0] = []
                    elif not resource_availability.get(int(ara_avail_hours.dayofweek) + 1):
                        resource_availability[int(ara_avail_hours.dayofweek) + 1] = []
                    ara_temp_hours = ara_avail_hours.hour_from
                    while ara_temp_hours < ara_avail_hours.hour_to:
                        if int(ara_avail_hours.dayofweek) == 6:
                            resource_availability[0].append(ara_temp_hours)
                        else:
                            resource_availability[int(ara_avail_hours.dayofweek) + 1].append(ara_temp_hours)
                        ara_temp_hours += 1
            # rec.ara_resource_hours_available = resource_availability
            rec.ara_resource_hours_available = json.dumps(resource_availability)

    def ara_send_email_task_assigned(self):
        """
        Function to send the email to notify the user for the task assigned.
        :return:
        """
        template_obj = self.env['mail.mail']
        if len(self.user_ids):
            for i in range(0,len(self.user_ids)):
                message_body = _("Hi %s, Task : %s has been assigned to you.") % \
                               (self.user_ids[i].name, self.name)

                template_data = {
                    'subject': _('Task Assignment Mail'),
                    'body_html': message_body,
                    'email_from': self.env.user.email,
                    'email_to': self.user_ids[i].email
                }
                template_id = template_obj.sudo().create(template_data)

            try:
                template_id.sudo().send(raise_exception=True)
            except MailDeliveryException as error:
                _logger.error(_('Task Assignment mail unsuccessful with the error : %s') % error)

    @api.model
    def ara_update_task_sequence(self, data):
        query = "WITH ara_task (id, parent_id, sequence) AS (\nVALUES"
        for index in data:
            if data[index].get('id'):
                vals = dict()
                if 'parent_id' in data[index]:
                    if data[index].get('parent_id'):
                        vals['parent_id'] = data[index].get('parent_id')
                    else:
                        vals['parent_id'] = False
                if 'sequence' in data[index]:
                    vals['sequence'] = data[index].get('sequence')
                query += ("\n(" + str(data[index].get('id')) + ',' + str(vals['parent_id']
                                                                        if vals.get('parent_id', False)
                                                                        else 'Null') + ',' +
                          str(vals.get('sequence', 0)) + ")" + ",")
                # self.env['project.task'].search([('id', '=', data[index].get('id'))]).write(vals)
        query = query[:-1] + "\n)" + "\nUPDATE project_task as t SET \n parent_id=kt.parent_id::integer,sequence=kt.sequence \nFROM ara_task as kt WHERE t.id = kt.id"
        self.env.cr.execute(query)
        _logger.info(_('Sequence Changed'))