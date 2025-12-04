/** @odoo-module **/

import {ksGanttRenderer} from "@ara_gantt_base/js/ara_gantt_renderer_new";
import { patch } from "@web/core/utils/patch";
import { jsonrpc } from "@web/core/network/rpc_service";

patch(ksGanttRenderer.prototype,{
    setup(){
        super.setup()
    },

    willstart(){
        var ara_def;
      var ara_pub_hol;
      var ara_super = super.willstart();
      if (this.active_id && this.ara_model_name == "project.task") {
        ara_def = jsonrpc("/web/dataset/call_kw",{
          model: "project.project",
          method: "ara_project_config",
          args: [this.active_id],
          kwargs:{}
        }).then(
          function (result) {
            this.ara_project_start = result.ara_project_start
              ? result.ara_project_start
              : false;
            this.ara_project_end = result.ara_project_end
              ? result.ara_project_end
              : false;
            this.ara_enable_project_deadline = result.ara_enable_project_deadline;
            this.ara_enable_task_dynamic_text =
              result.ara_enable_task_dynamic_text;
            this.ara_enable_task_dynamic_progress =
              result.ara_enable_task_dynamic_progress;
            this.ara_enable_weekends = result.ara_enable_weekends;
            this.ara_days_off = result.ara_days_off;
            this.ara_days_off_selection = result.ara_days_off_selection;
            this.ara_enable_quickinfo_extension =
              result.ara_enable_quickinfo_extension;
            this.ara_project_tooltip_config = result.ara_project_tooltip_config
              ? result.ara_project_tooltip_config
              : false;
            this.ara_hide_date = result.ara_hide_date;
            this.ara_allow_subtasks = result.ara_allow_subtasks;
          }.bind(this)
        );
      }
      // Get Project Public Holiday list
      ara_pub_hol = jsonrpc("/web/dataset/call_kw",{
        model: "project.project",
        method: "ara_public_holidays",
        args: [],
        kwargs:{}
      }).then(
        function (result) {
          this.ara_exclude_holiday = result;
        }.bind(this)
      );

      return Promise.all([ara_def, ara_pub_hol, ara_super]);



    }
})
