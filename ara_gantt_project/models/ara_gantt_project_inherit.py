from odoo import api, exceptions, fields, models, _
from odoo.exceptions import UserError
import pytz
import datetime
from pytz import timezone, UTC
from odoo.addons.base.models.ir_mail_server import MailDeliveryException
import logging
import json

_logger = logging.getLogger(__name__)


class araGanttViewProject(models.Model):
    _inherit = 'project.project'

    ara_project_start = fields.Datetime(string="Start Date", default=lambda self: fields.Datetime.now(), required=True)
    ara_project_end = fields.Datetime(string="End Date",
                                     default=lambda self: fields.Datetime.now() + datetime.timedelta(days=7),
                                     required=True)
    ara_enable_project_deadline = fields.Boolean(string='Deadline',
                                                help="Enable/Disable Deadline of the task.", default=True)
    ara_enable_task_dynamic_text = fields.Boolean(string='Dynamic Text',
                                                 help="Enable/Disable Task Dynamic Text.", default=True)
    ara_enable_task_dynamic_progress = fields.Boolean(string='Dynamic Progress',
                                                     help="Enable/Disable Task Dynamic Progress.", default=True)
    ara_days_off = fields.Boolean(string='Days Off', help="Enable to remove off days from the gantt", default=False)
    ara_hide_date = fields.Boolean(string='Hide Holiday Day', help='Hide holidays on the gantt view', default=False)
    ara_days_off_selection = fields.Many2many('ara.week.days', string="Select Days")

    ara_enable_quickinfo_extension = fields.Boolean(string='Quick Info',
                                                   help="Enable/Disable Quick Info.", default=True)

    ara_tooltip_task_name = fields.Boolean(string='Name', default=True, help='Enable task name on tooltip')
    ara_tooltip_task_duration = fields.Boolean(string='Duration', default=True, help='Enable task duration on tooltip')
    ara_tooltip_task_start_date = fields.Boolean(string='Start Date', default=True,
                                                help='Enable task start date on tooltip')
    ara_tooltip_task_end_date = fields.Boolean(string='End Date', default=True, help='Enable task end date on tooltip')
    ara_tooltip_task_progress = fields.Boolean(string='Progress', default=True, help='Enable task progress on tooltip')
    ara_tooltip_task_deadline = fields.Boolean(string='Deadline', default=True, help='Enable task deadline on tooltip')
    ara_tooltip_task_stage = fields.Boolean(string='Stage', default=True, help='Enable task stage on tooltip')
    ara_tooltip_task_constraint_type = fields.Boolean(string='Constraint Type', default=True,
                                                     help='Enable task constraint type on tooltip')
    ara_tooltip_task_constraint_date = fields.Boolean(string='Constraint Date', default=True,
                                                     help='Enable task constraint date on tooltip')

    ara_mail_timesheet_user = fields.Many2one('res.partner', string="Mail user")

    ara_project_task_json = fields.Char(compute="ara_compute_json_data_project_task")
    ara_project_task_linking = fields.Char(compute="ara_compute_json_data_project_task_link")

    @api.model
    def ara_project_config(self, project_id):
        ara_tooltip_fields = ['ara_tooltip_task_name', 'ara_tooltip_task_duration', 'ara_tooltip_task_start_date',
                             'ara_tooltip_task_end_date', 'ara_tooltip_task_progress', 'ara_tooltip_task_stage',
                             'ara_tooltip_task_constraint_type', 'ara_tooltip_task_constraint_date',
                             'ara_tooltip_task_deadline']
        ara_project_obj = self.env['project.project'].browse(project_id)
        ara_project_config = {
            'ara_project_start': ara_project_obj.ara_project_start if ara_project_obj.ara_project_start else False,
            'ara_project_end': ara_project_obj.ara_project_end if ara_project_obj.ara_project_end else False,
            'ara_enable_project_deadline': ara_project_obj.ara_enable_project_deadline,
            'ara_enable_task_dynamic_text': ara_project_obj.ara_enable_task_dynamic_text,
            'ara_enable_task_dynamic_progress': ara_project_obj.ara_enable_task_dynamic_progress,
            'ara_days_off': ara_project_obj.ara_days_off,
            'ara_hide_date': ara_project_obj.ara_hide_date,
            'ara_enable_quickinfo_extension': ara_project_obj.ara_enable_quickinfo_extension,
            'ara_allow_subtask': ara_project_obj.allow_subtask,
        }

        ara_day_off_list = []
        if ara_project_obj.ara_days_off:
            for rec in ara_project_obj.ara_days_off_selection:
                ara_day_off_list.append(rec.ara_day_no)

        ara_project_config['ara_days_off_selection'] = ara_day_off_list

        ara_project_tooltip_config = {}
        for config_field in ara_tooltip_fields:
            ara_project_tooltip_config[config_field] = ara_project_obj[config_field]

        ara_project_config['ara_project_tooltip_config'] = ara_project_tooltip_config
        return ara_project_config

    @api.model
    def ara_task_due_alert(self):
        """
        Function to check the task due date if the task due date is in 7 days, 3 days, 1 days then send the mail to the
        owner for the task deadline.
        :return:
        """

        # Todo: add this functionality on the basis of the project this functionality is enabled then send the mail
        #  otherwise don't send the mail.

        ara_today_date = datetime.datetime.today().date()
        ara_all_project = self.search([])

        for ara_project in ara_all_project:
            ara_all_task = self.env['project.task'].search([('project_id', '=', ara_project.id)])
            for ara_task in ara_all_task:
                for i in range(0, len(ara_task.user_ids)):
                    if ara_task.date_deadline and ara_task.user_ids:
                        if ara_today_date < ara_task.date_deadline and (ara_task.date_deadline - ara_today_date).days in [7, 3,
                                                                                                                      1]:
                            # Sending email to the user to remind the deadline of the task.
                            template_obj = self.env['mail.mail']
                            message_body = _(
                                "Hi %s, This mail is to remind you that task %s of project %s have only %s days for the deadline.") % \
                                           (
                                               ara_task.user_ids[i].name, ara_task.name, ara_task['project_id'].name,
                                               (ara_today_date - ara_task.date_deadline).days)
                            template_data = {
                                'subject': _('Task Deadline Reminder Mail'),
                                'body_html': message_body,
                                'email_from': self.env.user.email,
                                'email_to': ara_task.user_ids[i].email
                            }
                            template_id = template_obj.sudo().create(template_data)
                            try:
                                template_id.sudo().send(raise_exception=True)
                                _logger.info(
                                    _('Task deadline reminder mail send successfully for task : (%s), user (%s)') % (
                                        ara_task.name, ara_task.user_ids[i].name))
                            except MailDeliveryException as error:
                                _logger.error(
                                    _(
                                        'Task deadline reminder mail unsuccessfully for task : (%s), user (%s) \n error '
                                        'log : %s') % (
                                        ara_task.name, ara_task.user_ids[i].name, error))

    @api.model
    def ara_public_holidays(self):
        ara_project_holiday = []
        ara_pub_hol = self.env['resource.calendar.leaves'].search([('resource_id', '=', False)])
        for ara_holiday in ara_pub_hol:
            ara_hol_datetime = ara_holiday.date_from
            while ara_hol_datetime <= ara_holiday.date_to:
                if ara_hol_datetime not in ara_project_holiday:
                    ara_project_holiday.append(ara_hol_datetime)
                ara_hol_datetime += datetime.timedelta(days=1)
        return ara_project_holiday

    def ara_compute_json_data_project_task(self):
        for rec in self:
            ara_project_task_json = []
            ara_all_task_obj = self.env['project.task'].search([('project_id', '=', rec.id)])
            for ara_task in ara_all_task_obj:
                for ara_user in range(0, len(ara_task.user_ids)):
                    ara_project_task_json.append(
                        {
                            'id': 'task_' + str(ara_task.id),
                            'ara_task_start_date': str(ara_task.ara_start_datetime),
                            'ara_task_end_date': str(ara_task.ara_end_datetime),
                            'ara_task_id': 'task_' + str(ara_task.id),
                            'ara_task_name': ara_task.name,
                            'ara_task_color': ara_task.ara_color,
                            'ara_task_model': 'project.task',
                            'parent_id': 'task_' + str(ara_task.parent_id.id) if ara_task.parent_id.id else False,
                            'project_id': [ara_task.project_id.id, ara_task.project_id.name],
                            'partner_id': [ara_task.partner_id.id, ara_task.partner_id.name],
                            'company_id': [ara_task.company_id.id, ara_task.company_id.name],
                            'mark_as_important': ara_task.priority,
                            'ara_enable_task_duration': ara_task.ara_enable_task_duration,
                            'deadline': str(ara_task.date_deadline) if ara_task.date_deadline else False,
                            'progress': ara_task.progress,
                            'ara_allow_subtask': ara_task.ara_allow_subtask,
                            'ara_allow_parent_task': ara_task.ara_allow_subtask,
                            'ara_schedule_mode': ara_task.ara_schedule_mode,
                            'constraint_type': ara_task.ara_constraint_task_type,
                            'constraint_date': str(ara_task.ara_constraint_task_date) if ara_task.ara_constraint_task_date else False,
                            'stage_id': [ara_task.stage_id.id, ara_task.stage_id.name],
                            'unscheduled': ara_task.ara_task_unschedule,
                            'ara_owner_task': [ara_task.user_ids[ara_user].id, ara_task.user_ids[ara_user].name] if ara_task.user_ids else False,
                            'resource_working_hours': ara_task.ara_resource_hours_per_day,
                            'type': ara_task.ara_task_type,
                            'ara_resource_hours_available': ara_task.ara_resource_hours_available,
                            'ara_task_link_json': ara_task.ara_task_link_json,
                        }
                    )
            rec.ara_project_task_json = json.dumps(ara_project_task_json)

    def ara_compute_json_data_project_task_link(self):
        for rec in self:
            ara_project_task_json = []
            ara_all_task_obj = self.env['project.task'].search([('project_id', '=', rec.id)])
            for ara_task in ara_all_task_obj:
                for ara_user in range(0,len(ara_task.user_ids)):
                    ara_project_task_json.append(
                        {
                            'id': 'task_' + str(ara_task.id),
                            'ara_task_start_date': str(ara_task.ara_start_datetime),
                            'ara_task_end_date': str(ara_task.ara_end_datetime),
                            'ara_task_id': 'task_' + str(ara_task.id),
                            'ara_task_name': ara_task.name,
                            'ara_task_color': ara_task.ara_color,
                            'ara_task_model': 'project.task',
                            'parent_id': 'task_' + str(ara_task.parent_id.id) if ara_task.parent_id.id else False,
                            'project_id': ara_task.project_id.id,
                            'mark_as_important': ara_task.priority,
                            'deadline': str(ara_task.date_deadline) if ara_task.date_deadline else False,
                            'progress': ara_task.progress,
                            'ara_allow_subtask': ara_task.ara_allow_subtask,
                            'ara_allow_parent_task': ara_task.ara_allow_subtask,
                            'ara_schedule_mode': ara_task.ara_schedule_mode,
                            'constraint_type': ara_task.ara_constraint_task_type,
                            'constraint_date': str(
                                ara_task.ara_constraint_task_date) if ara_task.ara_constraint_task_date else False,
                            'stage_id': [ara_task.stage_id.id, ara_task.stage_id.name],
                            'unscheduled': ara_task.ara_task_unschedule,
                            'ara_owner_task': [ara_task.user_ids[ara_user].id, ara_task.user_ids[ara_user].name] if ara_task.user_ids else False,
                            'resource_working_hours': ara_task.ara_resource_hours_per_day,
                            'type': ara_task.ara_task_type,
                            'ara_resource_hours_available': ara_task.ara_resource_hours_available,

                        }
                    )
            rec.ara_project_task_json = json.dumps(ara_project_task_json)

    @api.constrains('ara_days_off_selection')
    def _check_valid_ara_days_off_selection(self):
        for record in self:
            if len(record.ara_days_off_selection) == 7:
                raise UserError("Invalid value for Days selection. At least keep one working day")

    def write(self, vals):
        res = super(araGanttViewProject, self).write(vals)
        if vals.get('ara_days_off_selection'):
            for task in self.task_ids:
                task.ara_compute_task_duration()
        return res