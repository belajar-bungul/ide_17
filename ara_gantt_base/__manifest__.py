# -*- coding: utf-8 -*-
{
    'name': 'Odoo Gantt View Base',

    'summary': """
	""",

    'description': """

""",

    'author': '',

    'license': 'OPL-1',

    'currency': 'EUR',

    'price': '244',


    'category': 'Tools',

    'version': '17.0.0.0.1',


    'depends': ['base', 'base_setup'],

    'images': ['static/description/v17.jpg'],

    'data': ['views/ara_res_config_settings_view.xml', 'data/week_days_data.xml', 'security/ir.model.access.csv'],

    'assets': {'web.assets_backend': ['ara_gantt_base/static/src/scss/ara_mixins.scss',
                                      'ara_gantt_base/static/src/scss/ara_control_panel.scss',
                                      'ara_gantt_base/static/src/scss/ara_web_gantt.scss',
                                      'ara_gantt_base/static/src/scss/ara_control_panel_slider.scss',
                                      'ara_gantt_base/static/src/js/ara_gantt_view_new.js',
                                      'ara_gantt_base/static/src/js/ara_gantt_controller_new.js',
                                      'ara_gantt_base/static/src/js/Gantt_arch_parser.js',
                                      'ara_gantt_base/static/src/js/ara_gantt_model_new.js',
                                      'ara_gantt_base/static/src/js/ara_gantt_renderer_new.js',
                                      'ara_gantt_base/static/src/js/ara_recommend_colorpicker.js',
                                      'ara_gantt_base/static/lib/gantt_7.0.11_commercial/codebase/sources/dhtmlxgantt.js',
                                      'ara_gantt_base/static/lib/gantt_export.js',
                                      'ara_gantt_base/static/lib/gantt_fullscreen.js',
                                      'ara_gantt_base/static/lib/chart.min.js',
                                      'ara_gantt_base/static/src/xml/**/*',
                                      ],
               },
}
