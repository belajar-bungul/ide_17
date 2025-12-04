# -*- coding: utf-8 -*-
{
    'name': 'Odoo Gantt View Project',

    'summary': """

""",

    'description': """

""",


    'license': 'OPL-1',

    'currency': 'EUR',

    'price': '49',


    'category': 'Tools',

    'version': '17.0.1.0.1',

    'depends': ['ara_gantt_base', 'project', 'hr', 'hr_timesheet', 'hr_holidays'],


    'data': [
            'data/ara_task_due_alert.xml',
            'views/ara_gantt_task.xml',
            'views/ara_gantt_project_views.xml',
            'views/ara_project_task.xml',
            'views/ara_project_all_task.xml',
            'views/ara_gantt_import_wizard.xml',
            'reports/ara_tasks_report.xml',
            'reports/ara_timesheet_report.xml',
            'security/ir.model.access.csv'
    ],

    'assets': {'web.assets_backend': [
        'ara_gantt_project/static/src/js/ara_gantt_renderer_inherit.js',
        'ara_gantt_project/static/src/js/ara_gantt_controller.js']},
}
