/** @odoo-module **/

import { _t } from "@web/core/l10n/translation";
import {
    Component,
    onWillUpdateProps,
    useExternalListener,
    useRef,
    onMounted,
    onWillStart,
    onWillUnmount

} from "@odoo/owl";
import { renderToElement,renderToFragment,renderToString} from "@web/core/utils/render";
import {formatDate,formatDateTime,serializeDate, serializeDateTime} from "@web/core/l10n/dates";
import { localization } from "@web/core/l10n/localization";
import {parseDateTime,parseDate,} from "@web/core/l10n/dates";
import { session } from "@web/session";
import { loadJS,loadCSS } from "@web/core/assets";
import { jsonrpc } from "@web/core/network/rpc_service";
import { useService } from "@web/core/utils/hooks";

const { DateTime } = luxon;

export class ksGanttRenderer extends Component{
    static props = [
        "model",
        "arch",
        "class",
        "ksGanttConfig",
        "ksGanttCreateDp",
        "openDialog",
        "_KsOnDeleteRecord"
    ];


    setup(){
       var self = this;
       this.actionService = useService("action");
       var params = this.props.model.metaData;
      this.props.model.ksDataForGantt.records.forEach(record => {
       record.ara_tip = false;
       });
      this.ara_gantt_rendered = false;
      this.ara_gantt_config = params.info.ara_gantt_config;
      this.ara_isCreate = params.ara_isCreate;
      this.ara_isEdit = params.ara_isEdit;
      this.ara_no_drag = params.ara_no_drag;
      this.ara_hide_links = params.ara_hide_links;
      this.ara_fieldDetail = params.fields;
      this.string = params.string;
      this.ara_model_name = params.resModel;
      gantt.ara_model_name = params.resModel;
      this.active_id = this.props.model.context.active_id;
      this.ara_gantt_arch = params.ara_gantt_arch;
      gantt.config.grid_resize = true;
      gantt.config.date_grid = "%d/%m/%Y %h:%i";

      // Left grid columns with buttons.
      this.ara_left_grid_columns();

      // Change gantt view scale drop-down.
      this.ara_set_scale_dropdown();

      // Add export field details
      this.ara_export_field = params.info.ara_export_field;

      // Initialize gantt view scale level.
      gantt.ext.zoom.init(this.ara_zoom_config());
      // Default scale level.
      gantt.ext.zoom.setLevel("day");
      gantt.config.duration_unit = "hour";

      // Disable gantt view default lightbox popup to create new task.
      gantt.attachEvent(
        "onTaskCreated",
        function (task) {
          return false;
        }.bind(this)
      );
      onMounted(() => this.mounted());
      onWillStart(this.willstart);
      onWillUpdateProps(this._render);
      onWillUnmount(()=> this.ara_unmount_gantt());


      // TODO (remove external listener because this is not the correct way to do it.)
      useExternalListener(document, "click", this.clickGridButton.bind(this));


    }
    willstart(){
        var self = this;
      var ksGetTheme = jsonrpc("/web/dataset/call_kw",{
        model: "res.config.settings",
        method: "ara_gantt_view_theme",
        args:[],
        kwargs:{}
      }).then(function (result) {
        // Apply library theme css files.
        if (!result.ara_gantt_view_theme)
          result.ara_gantt_view_theme = "dhtmlxgantt_terrace.css";
        var ara_gantt_lib_theme =
          "/ara_gantt_base/static/lib/gantt_7.0.11_commercial/codebase/skins/" +
          result.ara_gantt_view_theme;
        loadCSS(ara_gantt_lib_theme);

        // Apply custom theme css files.
        if (result.ara_gantt_view_theme == "dhtmlxgantt_meadow.css") {
          loadCSS(
            "/ara_gantt_base/static/src/css/skins/ara_meadow.css"
          );
        }
        if (result.ara_gantt_view_theme == "dhtmlxgantt_broadway.css") {
          loadCSS(
            "/ara_gantt_base/static/src/css/skins/ara_broadway.css"
          );
        }
        if (result.ara_gantt_view_theme == "dhtmlxgantt_material.css") {
          loadCSS(
            "/ara_gantt_base/static/src/css/skins/ara_material.css"
          );
        }
        if (result.ara_gantt_view_theme == "dhtmlxgantt_contrast_white.css") {
          loadCSS(
            "/ara_gantt_base/static/src/css/skins/ara_contrast-white.css"
          );
        }
        if (result.ara_gantt_view_theme == "dhtmlxgantt_contrast_black.css") {
          loadCSS(
            "/ara_gantt_base/static/src/css/skins/ara_contrast-black.css"
          );
        }
        if (result.ara_gantt_view_theme == "dhtmlxgantt_terrace.css") {
          loadCSS(
            "/ara_gantt_base/static/src/css/skins/ara_terrace.css"
          );
        }

        // Enable/Disable RTL of the gantt view.
        if (result.ara_gantt_rtl == "True") {
          gantt.config.rtl = true;
        } else {
          gantt.config.rtl = false;
        }
      });
      return Promise.all([ksGetTheme]);


    }


    mounted(){
        this.ara_renderGantt();
        this.ara_gantt_rendered = true;
        gantt.showDate(new Date());

    }

    ara_renderGantt () {
      var self = this;
      // List of attached events for the gantt view, so we can de-attach the events after the view gets destroy.
      gantt.config.ara_attached_events = [];

      var range = gantt.getSubtaskDates();
      var end_date = new Date();
      end_date.setDate(end_date.getDate() + 4);

      // Initialize the gantt view.
      gantt.config.ara_link_data = [];
      gantt.config.drag_project = true;
      gantt.config.drag_resize = true;
      gantt.config.show_links = true;
      gantt.config.sort = true;

      self.ara_gantt_plugins();

      gantt.config.auto_scheduling = true;
      gantt.config.keyboard_navigation_cells = true;

      this.ara_handle_critical_tasks();

      gantt.ara_project_settings = {};

      // Check settings gantt view feature settings is enable from project settings or not.
      if (
        this.ara_enable_task_dynamic_text === undefined ||
        this.ara_enable_task_dynamic_text
      ) {
        this.ara_enable_task_dynamic_text = true;
        gantt.ara_project_settings["ara_enable_task_dynamic_text"] = true;
      }

      this.ara_select_columns();

      // Manage task ordering.
      this.ara_task_drag_and_drop();

      this.ara_handle_non_working_timeline();
      this.ara_handle_group_by_text();

      this.props.ksGanttConfig();
      this.props.ksGanttCreateDp();

      // Set gantt view height.
      var ara_extra_space =
        $(".o_main_navbar").height() +
        $(".o_control_panel").height() +
        $(".ara_gantt_right_control").height();
        $(".ara_gantt_view_content").height(
        window.outerHeight - ara_extra_space
      );

      this.ara_handle_task_side_content();

      gantt.config.ara_project_tooltip_config = this.ara_project_tooltip_config;

      // function to manages tooltip of the task.
      gantt.templates.tooltip_text = function (start, end, task) {
        var ara_tooltip_text = "";

        // Task Name
        if (gantt.config.ara_project_tooltip_config) {
          if (gantt.config.ara_project_tooltip_config.ara_tooltip_task_name) {
            ara_tooltip_text +=
              "<b>" + _t("Title : ") + "</b> " + task.text + "<br/>";
          }
        } else {
          ara_tooltip_text +=
            "<b>" + _t("Title : ") + "</b> " + task.text + "<br/>";
        }

        // Task duration
        if (gantt.config.ara_project_tooltip_config) {
          if (gantt.config.ara_project_tooltip_config.ara_tooltip_task_duration) {
            if (task.ara_task_duration) {
              ara_tooltip_text +=
                "<b>" +
                _t("Duration :") +
                "</b> " +
                task.ara_task_duration +
                " <br/>";
            } else {
              ara_tooltip_text +=
                "<b>" +
                _t("Duration :") +
                "</b> " +
                task.ara_task_difference +
                "<br/>";
            }
          }
        } else {
          if (task.ara_task_duration) {
            ara_tooltip_text +=
              "<b>" +
              _t("Duration :") +
              "</b> " +
              task.ara_task_duration +
              " <br/>";
          } else {
            ara_tooltip_text +=
              "<b>" +
              _t("Duration :") +
              "</b> " +
              task.ara_task_difference +
              "<br/>";
          }
        }

        // Task start date
        if (gantt.config.ara_project_tooltip_config) {
          if (
            gantt.config.ara_project_tooltip_config.ara_tooltip_task_start_date
          ) {
            ara_tooltip_text +=
              "<b>" +
              _t("Start Date : ") +
              "</b> " +
              gantt.ara_gantt_view_datetime_format(task.start_date) +
              "<br/>";
          }
        } else {
          ara_tooltip_text +=
            "<b>" +
            _t("Start Date : ") +
            "</b> " +
            gantt.ara_gantt_view_datetime_format(task.start_date) +
            "<br/>";
        }

        // Task end date
        if (gantt.config.ara_project_tooltip_config) {
          if (gantt.config.ara_project_tooltip_config.ara_tooltip_task_end_date) {
            ara_tooltip_text +=
              "<b>" +
              _t("End Date : ") +
              "</b> " +
              gantt.ara_gantt_view_datetime_format(task.end_date) +
              "<br/>";
          }
        } else {
          ara_tooltip_text +=
            "<b>" +
            _t("End Date : ") +
            "</b> " +
            gantt.ara_gantt_view_datetime_format(task.end_date) +
            "<br/>";
        }

        // Task Stage Id
        if (
          gantt.config.ara_project_tooltip_config &&
          ["task", "milestone"].includes(task.type)
        ) {
          if (gantt.config.ara_project_tooltip_config.ara_tooltip_task_stage) {
            ara_tooltip_text +=
              "<b>" +
              _t("Stage : ") +
              "</b> " +
              (task.stage_id ? task.stage_id[1] : task.stage_id) +
              "<br/>";
          }
        } else if (["task", "milestone"].includes(task.type)) {
          ara_tooltip_text +=
            "<b>" +
            _t("Stage : ") +
            "</b> " +
            (task.stage_id ? task.stage_id[1] : task.stage_id) +
            "<br/>";
        } else if (
          !task.type &&
          gantt.config.ara_project_tooltip_config &&
          gantt.config.ara_project_tooltip_config.ara_tooltip_task_stage
        ) {
          ara_tooltip_text +=
            "<b>" +
            _t("Stage : ") +
            "</b> " +
            (task.stage_id ? task.stage_id : false) +
            "<br/>";
        }

        // Task Deadline
        if (
          gantt.config.ara_project_tooltip_config &&
          ["task", "milestone"].includes(task.type)
        ) {
          if (
            gantt.config.ara_project_tooltip_config.ara_tooltip_task_deadline &&
            task.ara_deadline_tooltip
          ) {
            ara_tooltip_text +=
              "<b>" +
              _t("Deadline : ") +
              "</b> " +
              gantt.ara_gantt_view_datetime_format(task.ara_deadline_tooltip) +
              "<br/>";
          }
        } else if (
          task.ara_deadline_tooltip &&
          ["task", "milestone"].includes(task.type)
        ) {
          ara_tooltip_text +=
            "<b>" +
            _t("Deadline : ") +
            "</b> " +
            gantt.ara_gantt_view_datetime_format(task.ara_deadline_tooltip) +
            "<br/>";
        }

        // Task Progress
        if (
          gantt.config.ara_project_tooltip_config &&
          ["task", "milestone"].includes(task.type)
        ) {
          if (gantt.config.ara_project_tooltip_config.ara_tooltip_task_progress) {
            ara_tooltip_text +=
              "<b>" +
              _t("Progress : ") +
              "</b> " +
              Math.round(task.progress * 100) +
              "%" +
              "<br/>";
          }
        } else if (["task", "milestone"].includes(task.type)) {
          ara_tooltip_text +=
            "<b>" +
            _t("Progress : ") +
            "</b> " +
            Math.round(task.progress * 100) +
            "%" +
            "<br/>";
        } else if (
          !task.type &&
          gantt.config.ara_project_tooltip_config &&
          gantt.config.ara_project_tooltip_config.ara_tooltip_task_progress
        ) {
          ara_tooltip_text +=
            "<b>" +
            _t("Progress : ") +
            "</b> " +
            Math.round(task.progress * 100) +
            "%" +
            "<br/>";
        }

        // Task Constraint Type
        if (
          gantt.config.ara_project_tooltip_config &&
          ["task", "milestone"].includes(task.type)
        ) {
          if (
            gantt.config.ara_project_tooltip_config
              .ara_tooltip_task_constraint_type
          ) {
            ara_tooltip_text +=
              "<b>" +
              _t("Constraint Type : ") +
              "</b> " +
              gantt.locale.labels[task.constraint_type] +
              "<br/>";
          }
        } else if (["task", "milestone"].includes(task.type)) {
          ara_tooltip_text +=
            "<b>" +
            _t("Constraint Type : ") +
            "</b> " +
            gantt.locale.labels[task.constraint_type] +
            "<br/>";
        } else if (
          !task.type &&
          gantt.config.ara_project_tooltip_config &&
          gantt.config.ara_project_tooltip_config.ara_tooltip_task_constraint_type
        ) {
          ara_tooltip_text +=
            "<b>" +
            _t("Constraint Type : ") +
            "</b> " +
            gantt.locale.labels[task.constraint_type] +
            "<br/>";
        }

        // Task Constraint Date
        if (
          task.constraint_date &&
          !["asap", "alap"].includes(task.constraint_type)
        ) {
          if (
            gantt.config.ara_project_tooltip_config &&
            ["task", "milestone"].includes(task.type)
          ) {
            if (
              gantt.config.ara_project_tooltip_config
                .ara_tooltip_task_constraint_date &&
              task.constraint_date &&
              ["asap", "alap"].indexOf(task.constraint_type) < 0
            ) {
              ara_tooltip_text +=
                "<b>" +
                _t("Constraint Date : ") +
                "</b> " +
                gantt.ara_gantt_view_datetime_format(task.constraint_date) +
                "<br/>";
            }
          } else if (
            task.constraint_date &&
            ["asap", "alap"].indexOf(task.constraint_type) < 0 &&
            ["task", "milestone"].includes(task.type)
          ) {
            ara_tooltip_text +=
              "<b>" +
              _t("Constraint Date : ") +
              "</b> " +
              gantt.ara_gantt_view_datetime_format(task.constraint_date) +
              "<br/>";
          } else if (
            !task.type &&
            gantt.config.ara_project_tooltip_config &&
            gantt.config.ara_project_tooltip_config
              .ara_tooltip_task_constraint_date
          ) {
            ara_tooltip_text +=
              "<b>" +
              _t("Constraint Date : ") +
              "</b> " +
              gantt.ara_gantt_view_datetime_format(task.constraint_date) +
              "<br/>";
          }
        }

        return ara_tooltip_text;
      };

      // Add deadline for new task.
      gantt.config.ara_attached_events.push(
        gantt.attachEvent("onTaskLoading", function (task) {
          if (task.deadline) {
            task.deadline = parseDateTime(task.deadline,localization.dateTimeFormat).toJSDate();
          }else{
          return true;
          }
        })
      );

      // Task quick info.
      self.ara_task_quick_info();

      // Gantt view linked task.
      self.ara_linked_task_info();

      // Gantt view dynamic task content.
      self.ara_task_dynamic_content();

      // Enable/disable dynamic progress
      gantt.config.ara_task_dynamic_progress = false;
      if (
        this.ara_enable_task_dynamic_progress == undefined ||
        this.ara_enable_task_dynamic_progress
      ) {
        gantt.config.ara_task_dynamic_progress = true;
      }

      if (this.ara_days_off) {
        gantt.config.ara_days_off_selection = this.ara_days_off_selection;
        gantt.config.ara_days_off = this.ara_days_off;
        gantt.config.ara_hide_date = this.ara_hide_date;
      }
      gantt.config.ara_exclude_holiday = this.ara_exclude_holiday;
      if (gantt.config.ara_exclude_holiday) {
        self.ara_exclude_holiday_function();
      }
      self.ara_days_off_func();

      // Manage gantt view layout.
      self.ara_gantt_layout();
      gantt.config.ara_resource_panel_render = false;
      if (gantt.config.ara_show_resource_panel) self.ara_resource_panel();
      // Enable smart rendering for gantt view.
      gantt.config.smart_rendering = true;
      gantt.config.ara_is_fullscreen = false;
      gantt.config.ara_gantt_task_data = this.ara_parse_gantt_data();

      // set full screen element.
      this.ara_full_screen_element();
      this.ara_control_panel_slider();

      // Manage datetime format.
      this.ara_gantt_view_datetime_format();
      gantt.config.show_unscheduled = true;
      if ($(".oe_dashboard").length) {
        $("#ara_toggle_fullscreen").css("display", "none");
        gantt.config.autosize = "y";
      } else {
        gantt.config.autosize = false;
      }

      gantt.init($(".ara_gantt_view_content").get(0));
      //            if (gantt.config.ara_show_resource_panel && gantt.config.ara_owner_task_list) {
      //                gantt.config.ara_resources_store.parse(gantt.config.ara_owner_task_list);
      //            }
      if (gantt.config.ara_render_count) {
        gantt.clearAll();
        gantt.config.ara_disable_graph_overlay = true;
      }
      gantt.config.ara_render_count = true;
      gantt.parse(gantt.config.ara_gantt_task_data);
      // Add markers
      this.ara_handle_gantt_view_marker();
      gantt.addTaskLayer(gantt.config.ara_task_extra_info);
      gantt.render();
      this.ara_disable_control_panel_buttons();
      // gantt view overlay.
      this.ara_gantt_overlay_canvas();

      // Event to stop drag task if user don't have the permission for edit and task is in auto mode.
      gantt.config.ara_attached_events.push(
        gantt.attachEvent(
          "onBeforeTaskDrag",
          function (id, mode, e) {
            // Do not move group by task.
            if (gantt.getTask(id).type == "project") return false;
            if (this.ara_no_drag) return false;

            if (gantt.getTask(id).ara_task_no_drag) {
              return false;
            }

            if (
              !this.ara_isEdit ||
              gantt.getTask(id).ara_schedule_mode == "auto"
            ) {
              return false;
            }
            return true;
          }.bind(self)
        )
      );
    }

    _render() {
      Promise.resolve();
      if (gantt.ara_no_reload) {
        gantt.ara_no_reload = false;
        return false;
      }
      if (this.ara_gantt_rendered) {
        gantt.clearAll();
        this.ara_task_drag_and_drop();
        //                if (gantt.config.ara_show_resource_panel)
        //                    this.ara_resource_panel();
        delete gantt.config.ara_owner_task_list;
        gantt.config.ara_gantt_task_data = this.ara_parse_gantt_data();
        gantt.config.counter = true;
        if (
          gantt.config.ara_show_resource_panel &&
          gantt.config.ara_owner_task_list &&
          gantt.config.counter
        ) {
          gantt.config.ara_resources_store.parse(
            gantt.config.ara_owner_task_list
          );
          gantt.config.counter = false;
        }
        gantt.parse(gantt.config.ara_gantt_task_data);
        // Add markers
        this.ara_handle_gantt_view_marker();
      }

}
        // Set left grid columns.
    ara_left_grid_columns() {
    var self = this;
      var ara_col_header = renderToString("ara_gantt_base.ara_col_header"),
        ara_col_content_buttons = function (task) {
           return renderToString("ara_gantt_base.ara_col_content_buttons", {
            task: task,
            create:
              this.ara_gantt_config &&
              this.ara_gantt_config.ara_hide_sub_task_icon == "True"
                ? false
                : this.ara_isCreate,
          });
        }.bind(this);
      // Column defined here.
      let ara_gantt_config_columns = [
        {
          name: "ara_progress_color",
          label: "",
          width: 7,
          template: function (ara_task) {
            if (["task", "milestone"].indexOf(ara_task.type) > -1) {
              if (ara_task.ara_progress == 0) {
                // Red
                return "<div class='ara_progress_sec ara_progress_red'></div>";
              } else if (ara_task.ara_progress > 0 && ara_task.ara_progress < 100) {
                // Yellow
                return "<div class='ara_progress_sec ara_progress_yellow'></div>";
              } else if (ara_task.ara_progress == 100) {
                // green.
                return "<div class='ara_progress_sec ara_progress_green'></div>";
              }
            }
            return "";
          },
        },
        {
          name: "text",
          label: _t("Title"),
          tree: true,
          width: 200,
          resize: true,
          template: function (obj) {
            var ara_column_str = "";
            if (obj.deadline) {
              var deadline = new Date(obj.deadline);
              if (deadline && obj.end_date > deadline) {
                ara_column_str += '<div class="overdue-indicator">!</div>';
              }
            }
            if (obj.mark_as_important == "1") {
              ara_column_str +=
                "<div class='ara-gv-mark-as-important'><i class='fa fa-star'></i></div>";
            }
            return ara_column_str + obj.text;
          },
        },
        {
          name: "duration",
          label: _t("Duration"),
          align: "center",
          resize: true,
          width: 95,
          template: function (task) {
            if (task.unscheduled) {
              return "";
            }
            //                        if(task.ara_task_duration){
            //                            return task.ara_task_duration + ' days';
            //                        }
            let ara_task_difference = "";
            let ara_diff_ms = task.end_date - task.start_date;
            let ara_hours = Math.floor(ara_diff_ms / 1000 / 60 / 60);

            let ara_days = Math.floor(ara_hours / 24);
            let ara_rem_hours = ara_hours % 24;
            let ara_minute = Math.floor(ara_diff_ms / 60000) % 60;
            let ara_seconds = (ara_diff_ms / 1000) % 60;

            if (ara_days) ara_task_difference += ara_days + _t(" day, ");

            ara_task_difference +=
              (ara_rem_hours < 10 ? "0" + ara_rem_hours : ara_rem_hours) + ":";
            ara_task_difference += ara_minute < 10 ? "0" + ara_minute : ara_minute;
            task.ara_task_difference = ara_task_difference;
            task.ara_task_duration = ara_task_difference;
            return ara_task_difference;
          },
        },
        {
          name: "start_date",
          align: "center",
          label: _t("Start Time"),
          resize: true,
          width: 130,
          template: function (task) {
            if (task.start_date) {
              return gantt.ara_gantt_view_datetime_format(task.start_date);
            }
            return "";
          },
        },
      ];
      // Check for owner columns.
      if (this.ara_gantt_config && !this.ara_gantt_config.ara_hide_grid_owner) {
        ara_gantt_config_columns.push({
          name: "owner",
          width: 80,
          label: _t("Owner"),
          align: "center",
          sort: false,
          template: function (task) {
            if (task.ara_owner_task) {
              if (Array.isArray(task.ara_owner_task)) return task.ara_owner_task[1];
              else return task.ara_owner_task;
            }
            return "";
          },
        });
      }

      if (this.ara_gantt_arch && this.ara_gantt_arch.planned_hours) {
          ara_gantt_config_columns.push({
            name: "planned_hours",
            width: 100,
            label: _t("Planned Hours"),
            align: "center",
            sort: false,
            template: function (task) {
              if (task.planned_hours) {
                return task.planned_hours;
              }
              return 0;
            },
          });
        }

//       Added grid button.
      ara_gantt_config_columns.push({
        name: "buttons",
        label: this.ara_isCreate ? ara_col_header : false,
        width: 75,
        sort: false,
        template: ara_col_content_buttons,
      });

      gantt.config.columns = ara_gantt_config_columns;

    }
    clickGridButton(ev) {
        if ($(ev.target).hasClass("ara_gantt_grid_edit")){
             const task_id = ev.target.getAttribute("task_id");
             this.props.openDialog({resId:task_id})
        }else if ($(ev.target).hasClass("ara_gantt_grid_delete")){
            const task_id = ev.target.getAttribute("task_id");
            this.props._KsOnDeleteRecord(task_id)
        }else if ($(ev.target).hasClass("ara_gantt_grid_add")){
            var context = {};
            var task_id = ev.target.getAttribute("task_id");
            if (task_id) {
                var ara_gantt = gantt.getTask(task_id);
                if (ara_gantt.type == "project") {
                    context["open_new_task_form"] = true;
                    context["default_project_id"] = parseInt(task_id);
                } else {
                    context["open_new_task_form"] = true;
                    context["default_project_id"] = parseInt(ara_gantt.project_id);
                    if (!context["default_project_id"] && this.context) {
                        context["default_project_id"] = this.context.default_project_id;
                    }
                    if (parseInt(task_id).toString() == "NaN") {
                        task_id = task_id.split("_")[1];
                    }
                    if (ara_gantt.ara_allow_subtask)
                        context["default_parent_id"] = parseInt(task_id);
                }
            }
            this.props.openDialog(context);

        }


    }




    ara_set_scale_dropdown() {
      gantt.attachEvent("onGanttRender", function () {
        var ara_selected_zoom_level =
          gantt.ext.zoom.getLevels()[gantt.ext.zoom.getCurrentLevel()];
        var $ara_zoom_selection = $("select#ara_gantt_view_zoom");
        if (
          $ara_zoom_selection.length &&
          ara_selected_zoom_level.name != $ara_zoom_selection[0].value
        ) {
          $ara_zoom_selection[0].value = ara_selected_zoom_level.name;
        }
      });
    }

    ara_zoom_config() {
      // Gantt view scaling configuration.
      return {
        levels: [
          {
            name: "15 minutes",
            scale_height: 50,
            min_column_width: 40,
            scales: [
              {
                unit: "hour",
                step: 1,
                format: "%d %M - %h %A",
              },
              {
                unit: "minute",
                step: 15,
                format: "%i",
              },
            ],
          },
          {
            name: "30 minutes",
            scale_height: 50,
            min_column_width: 60,
            scales: [
              {
                unit: "hour",
                step: 1,
                format: "%d %M - %h %A",
              },
              {
                unit: "minute",
                step: 30,
                format: "%i",
              },
            ],
          },
          {
            name: "2 hour",
            scale_height: 50,
            min_column_width: 40,
            scales: [
              {
                unit: "day",
                step: 1,
                format: "%d %M",
              },
              {
                unit: "hour",
                step: 2,
                format: "%h %A",
              },
            ],
          },
          {
            name: "4 hour",
            scale_height: 50,
            min_column_width: 40,
            scales: [
              {
                unit: "day",
                step: 1,
                format: "%d %M",
              },
              {
                unit: "hour",
                step: 4,
                format: "%h %A",
              },
            ],
          },
          {
            name: "8 hour",
            scale_height: 50,
            min_column_width: 40,
            scales: [
              {
                unit: "day",
                step: 1,
                format: "%d %M",
              },
              {
                unit: "hour",
                step: 8,
                format: "%h %A",
              },
            ],
          },
          {
            name: "day",
            scale_height: 50,
            min_column_width: 40,
            scales: [
              {
                unit: "day",
                step: 1,
                format: "%d %M",
              },
              {
                unit: "hour",
                step: 1,
                format: "%h %A",
              },
            ],
          },
          {
            name: "week",
            scale_height: 50,
            min_column_width: 40,
            scales: [
              {
                unit: "week",
                step: 1,
                format: function (date) {
                  var dateToStr = gantt.date.date_to_str("%d %M");
                  var endDate = gantt.date.add(date, +6, "day");
                  return dateToStr(date) + " - " + dateToStr(endDate);
                },
              },
              {
                unit: "day",
                step: 1,
                format: "%j %D",
              },
            ],
          },
          {
            name: "month",
            scale_height: 50,
            min_column_width: 50,
            scales: [
              {
                unit: "month",
                format: "%F, %Y",
              },
              {
                unit: "day",
                step: 1,
                format: "%j %D",
              },
            ],
          },
          {
            name: "quarter",
            scale_height: 50,
            min_column_width: 60,
            scales: [
              {
                unit: "year",
                step: 1,
                format: "%Y",
              },
              {
                unit: "month",
                step: 3,
                format: "%F",
              },
            ],
          },
          {
            name: "year",
            scale_height: 50,
            min_column_width: 60,
            scales: [
              {
                unit: "year",
                step: 1,
                format: "%Y",
              },
              {
                unit: "month",
                step: 1,
                format: "%F",
              },
            ],
          },
        ],
        useKey: "altKey",
        trigger: "wheel",
        element: function () {
          return gantt.$root.querySelector(".gantt_task");
        },
      };
    }

    ara_gantt_plugins () {
      // Activate gantt view plugins.
      gantt.plugins({
        marker: true,
        keyboard_navigation: true,
        tooltip: true,
        critical_path: true,
        drag_timeline: true,
        auto_scheduling: true,
        quick_info:
          this.ara_model_name == "project.project" ||
          this.ara_enable_quickinfo_extension
            ? true
            : false,
        fullscreen: true,
        overlay: true,
      });
    }

    ara_handle_critical_tasks() {
      // Gantt view show critical task.
      gantt.templates.task_class = function (start, end, task) {
        if (gantt.config.highlight_critical_path && gantt.isCriticalTask(task))
          return "critical_task";
        return "";
      };

      // Gantt view show critical task link.
      gantt.templates.link_class = function (link) {
        if (gantt.config.highlight_critical_path && gantt.isCriticalLink(link))
          return "critical_link";
        return "";
      };
    }

    ara_select_columns() {
      gantt.config.ara_attached_events.push(
        gantt.attachEvent("onScaleClick", function (e, date) {
          this.config.ara_selected_column = date;
          var pos = gantt.getScrollState();
          gantt.render();
          gantt.scrollTo(pos.x, pos.y);
        })
      );
    }

    ara_task_drag_and_drop () {
      gantt.config.order_branch = false;
      gantt.config.order_branch_free = false;
      if (
        this.props.model.ksDataForGantt.groupedBy.length == 0 &&
        this.ara_model_name != "project.project"
      ) {
        gantt.config.order_branch = "marker";
        gantt.config.order_branch = true;
        if (this.ara_allow_subtasks) gantt.config.order_branch_free = true;
      }

      // Disable reorder from arch options
      if (this.ara_gantt_config && this.ara_gantt_config.ara_hide_task_reorder) {
        gantt.config.order_branch = false;
        gantt.config.order_branch_free = false;
      }

      // can't reorder task when group-by is enabled.
      gantt.config.ara_attached_events.push(
        gantt.attachEvent("onRowDragStart", function (id, target, e) {
          if (gantt.config.order_branch) return true;
          return false;
        })
      );
    }

    ara_handle_non_working_timeline() {
      // Highlight selected column on the gantt view.
      function ara_is_selected_column(column_date) {
        if (
          gantt.config.ara_selected_column &&
          column_date.valueOf() == gantt.config.ara_selected_column.valueOf()
        ) {
          return true;
        }
        return false;
      }

      // Function to change timeline color for non-working days.
      gantt.templates.timeline_cell_class = function (item, date) {
        // highlight selected column.
        if (ara_is_selected_column(date)) return "highlighted-column";
        // highlight days off days on the gantt view.
        // if resource doesn't have the available day.
        if (
          item.ara_owner_task &&
          item.ara_resource_hours_available &&
          !item.ara_resource_hours_available[date.getDay()] &&
          gantt.config.ara_enable_days_off
        ) {
          return "weekend";
        }
        if (
          item.ara_owner_task &&
          item.ara_resource_hours_available &&
          item.ara_resource_hours_available[date.getDay()] &&
          gantt.config.ara_enable_days_off
        ) {
          if (
            item.ara_resource_hours_available[date.getDay()].indexOf(
              date.getHours()
            ) < 0 &&
            gantt.getScale().unit == "hour"
          ) {
            return "weekend";
          }
        }
        if (!gantt.isWorkTime(date) && gantt.config.ara_enable_days_off) {
          return "weekend";
        }
      };
    }

    ara_handle_group_by_text() {
      // Text color bold when data is grouped.
      gantt.templates.grid_row_class = function (start, end, task) {
        if (task.ara_group_lvl) {
          return "ara_text_bold";
        }
        return "";
      };
    }

    ara_handle_task_side_content() {
      function ksRenderDiv(task, date, className) {
        var el = document.createElement("div");
        el.className = className;
        var sizes = gantt.getTaskPosition(task, date);
        el.style.left = sizes.left + "px";
        el.style.top = sizes.top + "px";
        return el;
      }

      function ksGetTaskFitValue(task) {
        var taskStartPos = gantt.posFromDate(task.start_date),
          taskEndPos = gantt.posFromDate(task.end_date);

        var width = taskEndPos - taskStartPos;
        var textWidth =
          ((task.text || "").length +
            (gantt.config.ara_task_dynamic_progress
              ? (" (" + Math.round(task.progress * 100) + "%)").length
              : 0)) *
          gantt.config.font_width_ratio;

        if (width < textWidth) {
          var ganttLastDate = gantt.getState().max_date;
          var ganttEndPos = gantt.posFromDate(ganttLastDate);
          if (ganttEndPos - taskEndPos < textWidth) {
            return "left";
          } else {
            return "right";
          }
        } else {
          return "center";
        }
      }

      function ara_compute_task_duration(task) {
        if (task.unscheduled) {
          return "";
        }
        let ara_task_difference = "";
        let ara_diff_ms = task.end_date - task.start_date;
        let ara_hours = Math.floor(ara_diff_ms / 1000 / 60 / 60);

        let ara_days = Math.floor(ara_hours / 24);
        ara_task_difference += ara_days + " days";
        return ara_task_difference;
      }

      // Draw deadline function manages the side content of the task eg. deadline icon, task name, etc.
      gantt.config.ara_task_extra_info = function draw_deadline(task) {
        var ara_left_text_position = 60;
        var ara_right_text_position = 10;
        var constraintType = gantt.getConstraintType(task);
        var types = gantt.config.constraint_types;
        var els = document.createElement("div");
        var ara_earliestStart_exist = false;

        if (task.unscheduled) {
          return false;
        }

        if (
          constraintType != types.ASAP &&
          constraintType != types.ALAP &&
          task.constraint_date &&
          task.constraint_date_enable
        ) {
          var dates = gantt.getConstraintLimitations(task);
          if (dates.earliestStart) {
            ara_earliestStart_exist = true;
            ara_left_text_position += 40;
            els.appendChild(
              ksRenderDiv(
                task,
                dates.earliestStart,
                "constraint-marker earliest-start"
              )
            );
          }

          if (dates.latestEnd) {
            ara_right_text_position += 40;
            els.appendChild(
              ksRenderDiv(task, dates.latestEnd, "constraint-marker latest-end")
            );
          }

          els.title =
            gantt.locale.labels[constraintType] +
            " " +
            gantt.templates.task_date(task.constraint_date);
        }

        if (task.progress >= 1) {
          ara_left_text_position += 30;
          var el = document.createElement("div");
          el.className = "ara_task_done";
          el.title = "Task completed";
          var sizes = gantt.getTaskPosition(task, task.start_date);
          el.style.left =
            sizes.left - 50 - (ara_earliestStart_exist ? 30 : 0) + "px";
          el.style.top = sizes.top + "px";
          els.appendChild(el);
        }

        // No of days in gantt chart.
        if (gantt.config.ara_no_of_days) {
          var task_duration_el = document.createElement("div");
          task_duration_el.textContent = ara_compute_task_duration(task);
          task_duration_el.className = "ara_task_left_text";
          var sizes = gantt.getTaskPosition(task, task.start_date);
          task_duration_el.style.left =
            sizes.left - ara_left_text_position + "px";
          task_duration_el.style.top = sizes.top + "px";
//          els.appendChild(task_duration_el);
          ara_left_text_position += 30;
        }

        if (
          ksGetTaskFitValue(task) === "left" &&
          gantt.ara_project_settings.ara_enable_task_dynamic_text
        ) {
          var el = document.createElement("div");
          el.textContent = task.text;
          if (gantt.config.ara_task_dynamic_progress) {
            el.textContent += " (" + Math.round(task.progress * 100) + "%)";
          }
          el.className = "ara_task_left_text";
          var sizes = gantt.getTaskPosition(task, task.start_date);
          var canvas = document.createElement("canvas");
          var ctx = canvas.getContext("2d");
          ara_left_text_position += ctx.measureText(el.textContent).width;
          el.style.left = sizes.left - (ara_left_text_position + 35) + "px";
          el.style.top = sizes.top + "px";
          els.appendChild(el);
        }

        var ara_task_text = "";
        // Manage right side task dynamic text.
        if (ksGetTaskFitValue(task) === "right") {
          // check if dynamic text is enabled then move the task text.
          if (gantt.ara_project_settings.ara_enable_task_dynamic_text) {
            var el = document.createElement("div");
            el.textContent = task.text;
            if (gantt.config.ara_task_dynamic_progress) {
              el.textContent += " (" + Math.round(task.progress * 100) + "%)";
            }
            el.className = "ara_task_left_text";
            var sizes = gantt.getTaskPosition(task, task.start_date);
            el.style.left =
              sizes.left +
              sizes.width +
              ara_right_text_position +
              (task.deadline &&
              task.deadline.valueOf() &&
              task.end_date.valueOf() > task.deadline.valueOf()
                ? 110
                : 0) +
              (task.type == "milestone" ? 20 : 0) +
              "px";
            el.style.top = sizes.top + "px";
            els.appendChild(el);
          }
        }

        // Add deadline icon on timeline.
        if (task.deadline) {
          var el = document.createElement("div");
          el.className = "ara_deadline";
          var sizes = gantt.getTaskPosition(task, task.deadline);

          el.style.left = sizes.left + "px";
          el.style.top = sizes.top + "px";

          el.setAttribute("title", gantt.templates.task_date(task.deadline));
          els.appendChild(el);
        }

        if (els.children.length) return els;
        return false;
      };
    }

    ara_task_quick_info() {
      // Hide quick info title.
      gantt.templates.quick_info_title = function (start, end, task) {
        return "";
      };
    }

    ara_linked_task_info() {
      var highlightTasks = [],
        highlightSearch = {};
      function reset(value) {
        if (value) {
          if (value.join() === highlightTasks.join()) {
            return;
          }
          highlightTasks = value;
          highlightSearch = {};
          highlightTasks.forEach(function (id) {
            highlightSearch[id] = true;
          });
          gantt.render();
        } else if (highlightTasks.length) {
          highlightTasks = [];
          highlightSearch = {};
          gantt.render();
        }
      }

      if (!gantt.config.ara_task_click_event) {
        let ara_task_click = gantt.attachEvent("onTaskClick", function (id) {
          var task = gantt.getTask(id);
          var group = gantt.getConnectedGroup(id);
          if (!group.tasks.length) {
            reset();
          } else {
            reset(group.tasks);
            gantt.message({
              text:
                "<strong>Selected task:</strong> " +
                task.text +
                "<br><strong>Connected Group:</strong><br> " +
                group.tasks
                  .map(function (t) {
                    return gantt.getTask(t).text;
                  })
                  .join("<br>"),
              expire: 5000,
            });
          }
          return true;
        });
        gantt.config.ara_task_click_event = ara_task_click;
      }

      gantt.templates.task_class = function (start, end, task) {
        if (highlightSearch[task.id]) return "ara_highlighted_task";
        return "";
      };

      gantt.config.ara_attached_events.push(
        gantt.attachEvent("onEmptyClick", function () {
          reset();
          return true;
        })
      );
    }

    // Manage side content of the task.
    ara_task_dynamic_content(){
      gantt.config.font_width_ratio = 7;
      var dateToStr = gantt.date.date_to_str("%j %F %H:%i");
      gantt.templates.leftside_text = function leftSideTextTemplate(
        start,
        end,
        task
      ) {
        var state = gantt.getState(),
          modes = gantt.config.drag_mode;
        if (state.drag_id == task.id) {
          if (
            state.drag_mode == modes.move ||
            (state.drag_mode == modes.resize && state.drag_from_start)
          ) {
            return dateToStr(gantt.roundDate(start));
          }
        }
        return "";
      };

      // Show overdue text.
      gantt.templates.rightside_text = function rightSideTextTemplate(
        start,
        end,
        task
      ) {
        var ara_task_text = "";
        if (task.deadline) {
          if (end.valueOf() > task.deadline.valueOf()) {
            var overdue = Math.ceil(
              Math.abs(
                (end.getTime() - task.deadline.getTime()) /
                  (24 * 60 * 60 * 1000)
              )
            );
            var text = " <b>Overdue: " + overdue + " days</b>";
            ara_task_text += text;
          }
        }

        function ksGetTaskFitValue(task) {
          var taskStartPos = gantt.posFromDate(task.start_date),
            taskEndPos = gantt.posFromDate(task.end_date);

          var width = taskEndPos - taskStartPos;
          var textWidth =
            ((task.text || "").length +
              (gantt.config.ara_task_dynamic_progress
                ? (" (" + Math.round(task.progress * 100) + "%)").length
                : 0)) *
            gantt.config.font_width_ratio;

          if (width < textWidth) {
            var ganttLastDate = gantt.getState().max_date;
            var ganttEndPos = gantt.posFromDate(ganttLastDate);
            if (ganttEndPos - taskEndPos < textWidth) {
              return "left";
            } else {
              return "right";
            }
          } else {
            return "center";
          }
        }

        // Show task end date while hover and drag task.
        var state = gantt.getState(),
          modes = gantt.config.drag_mode;

        if (state.drag_id == task.id) {
          if (
            state.drag_mode == modes.move ||
            (state.drag_mode == modes.resize && !state.drag_from_start)
          ) {
            if (
              state.drag_mode == modes.move ||
              (state.drag_mode == modes.resize && !state.drag_from_start)
            ) {
              if (ksGetTaskFitValue(task) === "right") {
                var ksTextWidth =
                  (task.text.length + 5) * gantt.config.font_width_ratio;
                return (
                  "<div style='margin-left:" +
                  ksTextWidth +
                  "px'>" +
                  dateToStr(gantt.roundDate(end)) +
                  "</div>"
                );
              }
              return dateToStr(gantt.roundDate(end));
            }
            //                        return dateToStr(gantt.roundDate(end));
          }
        }
        return ara_task_text;
      };

      gantt.templates.task_text = function taskTextTemplate(start, end, task) {
        var ara_task_text = "";
        if (
          getTaskFitValue(task) === "center" ||
          !gantt.ara_project_settings.ara_enable_task_dynamic_text
        ) {
          ara_task_text += task.text;
        }
        if (
          gantt.config.ara_task_dynamic_progress &&
          ara_task_text &&
          task.type != "project"
        ) {
          ara_task_text += " (" + Math.round(task.progress * 100) + "%)";
        }
        if (gantt.config.ara_no_of_days && ara_task_text && task.type != 'project'){
        var task_duration_el = document.createElement('div');
            task_duration_el.textContent = ara_compute_task_duration(task);
           ara_task_text += " " + task_duration_el.textContent;
        }



        if (!ara_task_text.length) return "";
        return ara_task_text;
      };
      function ara_compute_task_duration(task) {
                if (task.unscheduled) {
                    return "";
                }
                let ara_task_difference = "";
                let ara_diff_ms = task.end_date - task.start_date;
                let ara_hours = Math.floor(ara_diff_ms / 1000 / 60 / 60);

                let ara_days = Math.floor(ara_hours / 24);
                ara_task_difference += ara_days + ' days';
                return ara_task_difference;
            }

      function getTaskFitValue(task) {
        var taskStartPos = gantt.posFromDate(task.start_date),
          taskEndPos = gantt.posFromDate(task.end_date);

        var width = taskEndPos - taskStartPos;
        var textWidth =
          ((task.text || "").length +
            (gantt.config.ara_task_dynamic_progress
              ? (" (" + Math.round(task.progress * 100) + "%)").length
              : 0)) *
          gantt.config.font_width_ratio;
        if (width < textWidth) {
          var ganttLastDate = gantt.getState().max_date;
          var ganttEndPos = gantt.posFromDate(ganttLastDate);
          if (ganttEndPos - taskEndPos < textWidth) {
            return "left";
          } else {
            return "right";
          }
        } else {
          return "center";
        }
      }
    }

    ara_exclude_holiday_function () {
      // 24*7 availability
      gantt.setWorkTime({ day: 0, hours: ["0-24"] });
      gantt.setWorkTime({ day: 1, hours: ["0-24"] });
      gantt.setWorkTime({ day: 2, hours: ["0-24"] });
      gantt.setWorkTime({ day: 3, hours: ["0-24"] });
      gantt.setWorkTime({ day: 4, hours: ["0-24"] });
      gantt.setWorkTime({ day: 5, hours: ["0-24"] });
      gantt.setWorkTime({ day: 6, hours: ["0-24"] });

      // Exclude Days off day from work time;
      if (gantt.config.ara_days_off_selection) {
        for (var i = 0; i < gantt.config.ara_days_off_selection.length; i++) {
          gantt.setWorkTime({
            day: gantt.config.ara_days_off_selection[i],
            hours: false,
          });
        }
      }

      // function to set holiday
      for (var i = 0; i < gantt.config.ara_exclude_holiday.length; i++) {
        gantt.setWorkTime({
          date: this.ksConversionUtcToLocal(
            parseDateTime(gantt.config.ara_exclude_holiday[i],localization.dateTimeFormat)
          ),
          hours: false,
        });
      }

      gantt.config.work_time = true;
    }

    ara_days_off_func() {
      gantt.ignore_time = function (date) {
        if (
          this.config.ara_hide_date &&
          this.config.ara_days_off_selection &&
          this.config.ara_days_off_selection.indexOf(date.getDay()) > -1
        )
          return true;
        return false;
      };
    }

    ara_gantt_layout () {
      // Function to manage gantt view layout.
      var ara_gantt_cols = [];
      gantt.config.ara_grid_width = ($(window).width() / 100) * 30;
      // If grid hide option is not enable then show the grid.
      if (!gantt.config.ara_hide_grid_panel) {
        ara_gantt_cols.push(
          {
            width: gantt.config.ara_grid_width,
            min_width: gantt.config.ara_grid_width,
            rows: [
              {
                view: "grid",
                scrollX: "gridScroll",
                scrollable: true,
                scrollY: "scrollVer",
              },
              { view: "scrollbar", id: "gridScroll", group: "horizontal" },
            ],
          },
          { resizer: true, width: 0 }
        );
      }
      // Add task timeline grid on the gantt chart.
      ara_gantt_cols.push(
        {
          rows: [
            { view: "timeline", scrollX: "scrollHor", scrollY: "scrollVer" },
            { view: "scrollbar", id: "scrollHor", group: "horizontal" },
          ],
        },
        { view: "scrollbar", id: "scrollVer" }
      );

      if (!gantt.config.rtl) {
        gantt.config.layout = {
          css: "gantt_container",
          rows: [{ cols: ara_gantt_cols }],
        };
      } else {
        gantt.config.layout = {
          css: "gantt_container",
          rows: [
            {
              cols: [
                {
                  rows: [
                    {
                      view: "timeline",
                      scrollX: "scrollHor",
                      scrollY: "scrollVer",
                    },
                    {
                      view: "scrollbar",
                      id: "scrollHor",
                      scroll: "x",
                      group: "hor",
                    },
                  ],
                },
              ],
            },
          ],
        };

        if (!gantt.config.ara_hide_grid_panel) {
          gantt.config.layout.rows[0].cols.push(
            { resizer: true, width: 1 },
            {
              width: gantt.config.ara_grid_width,
              min_width: gantt.config.ara_grid_width,
              rows: [
                {
                  view: "grid",
                  scrollable: true,
                  scrollX: "scrollHor1",
                  scrollY: "scrollVer",
                },
                {
                  view: "scrollbar",
                  id: "scrollHor1",
                  scroll: "x",
                  group: "hor",
                },
              ],
            }
          );
        }

        gantt.config.layout.rows[0].cols.push({
          view: "scrollbar",
          id: "scrollVer",
        });
      }

      // Check for resource panel also
      if (gantt.config.ara_show_resource_panel) this.ara_resource_panel();
    }

     // Gantt view resource panel.
    ara_resource_panel() {
      /*
       *   Function to create gantt datastore for resource.
       */
      gantt.config.ara_resource_panel_render = true;
      var resourcePanelConfig = {
        columns: [
          {
            name: "name",
            label: "Name",
            template: function (resource) {
              return resource.label;
            },
          },
        ],
      };

      function calculateResourceLoad(tasks, scale) {
        var step = scale.unit;
        var timegrid = {};
        var scale_range = [];
        var ara_scale_range = scale.min_date;
        for (var i = 0; i < tasks.length; i++) {
          var task = tasks[i];
          var currDate = gantt.date[step + "_start"](new Date(task.start_date));
          while (currDate < task.end_date) {
            var date = currDate;
            var ara_scale_start_date = date; // Scale start date.
            currDate = gantt.date.add(currDate, scale.step, step); // Scale end date.
            var timestamp = date.valueOf();
            var ara_curr_date = date;
            // Check if current date is not the scale initial value.
            if (
              step == "hour" &&
              (scale.step == 2 || scale.step == 4 || scale.step == 8)
            ) {
              while (ara_curr_date.getHours() % scale.step) {
                var setHours = ara_curr_date.getHours() - 1;
                ara_curr_date.setHours(setHours);
                ara_curr_date.setSeconds(0);
                ara_curr_date.setMinutes(0);
                timestamp = ara_curr_date.valueOf();
                ara_scale_start_date = ara_curr_date;
              }
            }

            if (!timegrid[timestamp]) timegrid[timestamp] = 0;

            // If resource mode set to task
            if (gantt.config.ara_resource_mode == "tasks") {
              timegrid[timestamp] += 1;
            }
            // Resource mode set to hours.
            // Task Start -> task.start_date;
            // Task End -> task.end_date
            // Scale Start -> ara_scale_start_date
            // Scale End -> currDate
            // Compute hours on the basis of employee working hours.
            else var ara_start_hours;
            var ara_end_hours;
            // Compute start hour
            if (task.start_date.valueOf() == ara_scale_start_date.valueOf())
              ara_start_hours = new Date(ara_scale_start_date);
            if (
              task.start_date > ara_scale_start_date &&
              task.start_date < currDate
            )
              ara_start_hours = new Date(task.start_date);
            if (
              task.start_date < ara_scale_start_date &&
              task.end_date > ara_scale_start_date
            )
              ara_start_hours = new Date(ara_scale_start_date);

            // Compute end hour
            if (task.end_date.valueOf() == currDate.valueOf())
              ara_end_hours = new Date(currDate);
            if (task.end_date > ara_scale_start_date && task.end_date < currDate)
              ara_end_hours = new Date(task.end_date);
            if (task.end_date > currDate && task.start_date < currDate)
              ara_end_hours = new Date(currDate);

            while (ara_start_hours < ara_end_hours) {
              if (Object.keys(task.ara_resource_hours_available).length) {
                // Working hour key.
                var ara_key = ara_start_hours.getDay();
                if (ara_key < 0) ara_key = 6;

                var ara_avail_hours = task.ara_resource_hours_available[ara_key];
                if (
                  ara_avail_hours &&
                  ara_avail_hours.indexOf(ara_start_hours.getHours()) > -1
                ) {
                  timegrid[timestamp] += 1;
                }
              }
              ara_start_hours.setHours(ara_start_hours.getHours() + 1);
            }
          }
        }

        var timetable = [];
        var start, end;
        // Monkey patching for resource mode tasks
        if (gantt.config.ara_resource_mode == "tasks") {
          for (var i in timegrid) {
            start = new Date(i * 1);
            end = gantt.date.add(start, scale.step, step);
            var ara_count_task = 0;
            for (var ara_index = 0; ara_index < tasks.length; ara_index++) {
              if (start.getTime() == tasks[ara_index].start_date.getTime()) {
                ara_count_task += 1;
              } else if (
                start.getTime() < tasks[ara_index].start_date.getTime() &&
                tasks[ara_index].start_date.getTime() < end.getTime()
              ) {
                ara_count_task += 1;
              } else if (
                tasks[ara_index].start_date.getTime() < start.getTime() &&
                end.getTime() <= tasks[ara_index].end_date.getTime()
              ) {
                ara_count_task += 1;
              } else if (
                tasks[ara_index].start_date.getTime() < start.getTime() &&
                tasks[ara_index].end_date.getTime() <= end.getTime() &&
                tasks[ara_index].start_date.getTime() != end.getTime() &&
                start < tasks[ara_index].end_date.getTime()
              ) {
                ara_count_task += 1;
              }
            }

            timetable.push({
              start_date: start,
              end_date: end,
              value: ara_count_task,
            });
          }

          return timetable;
        }

        for (var i in timegrid) {
          start = new Date(i * 1);
          end = gantt.date.add(start, scale.step, step);
          timetable.push({
            start_date: start,
            end_date: end,
            value: timegrid[i],
          });
        }

        return timetable;
      }

      var renderResourceLine = function (resource, timeline) {
        var tasks = gantt.getTaskBy("user", resource.id);
        var timetable = calculateResourceLoad(tasks, timeline.getScale());
        var row = document.createElement("div");

        for (var i = 0; i < timetable.length; i++) {
          var day = timetable[i];

          var css = "";
          if (day.value <= 8) {
            css = "gantt_resource_marker gantt_resource_marker_ok";
          } else {
            css = "gantt_resource_marker gantt_resource_marker_overtime";
          }

          var sizes = timeline.getItemPosition(
            resource,
            day.start_date,
            day.end_date
          );
          var el = document.createElement("div");
          el.className = css;

          el.style.cssText = [
            "left:" + sizes.left + "px",
            "width:" + sizes.width + "px",
            "position:absolute",
            "height:" + (gantt.config.row_height - 1) + "px",
            "line-height:" + sizes.height + "px",
            "top:" + sizes.top + "px",
          ].join(";");

          el.innerHTML = day.value;
          row.appendChild(el);
        }
        return row;
      };

      var resourceLayers = [renderResourceLine, "taskBg"];

      var ara_resource_mode_hours = document.createElement("input");
      ara_resource_mode_hours.setAttribute("type", "radio");
      ara_resource_mode_hours.className = "ara-resource-mode";
      ara_resource_mode_hours.setAttribute("name", "resource-mode");
      ara_resource_mode_hours.setAttribute("value", "hours");


      var ara_resource_mode_tasks = document.createElement("input");
      ara_resource_mode_tasks.setAttribute("type", "radio");
      ara_resource_mode_tasks.className = "ara-resource-mode";
      ara_resource_mode_tasks.setAttribute("name", "resource-mode");
      ara_resource_mode_tasks.setAttribute("value", "tasks");

      if (gantt.config.ara_resource_mode == "tasks") {
        ara_resource_mode_tasks.setAttribute("checked", "true");
      } else if (gantt.config.ara_resource_mode == "histogram") {
        ara_resource_mode_histogram.setAttribute("checked", "true");
      } else {
        ara_resource_mode_hours.setAttribute("checked", "true");
      }

      if (!gantt.config.rtl) {
        gantt.config.layout.rows.push(
          { resizer: true, width: 1, next: "resources" },
          {
            height: 35,
            cols: [
              {
                html: "",
                group: "grids",
                width: gantt.config.ara_grid_width,
                min_width: gantt.config.ara_grid_width,
              },
              { resizer: true, width: 1 },
              {
                html:
                  "<label> Hours " +
                  ara_resource_mode_hours.outerHTML +
                  "</label> <label> Tasks " +
                  ara_resource_mode_tasks.outerHTML +
                  "</label>",
                css: "resource-controls",
              },
            ],
          },
          {
            id: "resources",
            config: resourcePanelConfig,
            cols: [
              {
                view: "grid",
                id: "resourceGrid",
                group: "grids",
                bind: "resources",
                scrollY: "resourceVScroll",
                width: gantt.config.ara_grid_width,
                min_width: gantt.config.ara_grid_width,
              },
            ],
          }
        );
        // Insert div for task resource type hours/tasks
        if (
          gantt.config.ara_resource_mode == "tasks" ||
          gantt.config.ara_resource_mode == "hours" ||
          gantt.config.ara_resource_mode === undefined
        ) {
          gantt.config.layout.rows[3].cols.push(
            { resizer: true, width: 1, group: "vertical" },
            {
              view: "timeline",
              id: "resourceTimeline",
              bind: "resources",
              bindLinks: null,
              layers: resourceLayers,
              scrollX: "scrollHor",
              scrollY: "resourceVScroll",
            },
            { view: "scrollbar", id: "resourceVScroll", group: "vertical" }
          );
        }
      } else {
        gantt.config.layout.rows.push(
          { resizer: true, width: 1, next: "resources" },
          {
            height: 35,
            cols: [
              {
                html: "",
                group: "grids",
                width: gantt.config.ara_grid_width,
                min_width: gantt.config.ara_grid_width,
              },
              { resizer: true, width: 1 },
              {
                html:
                  "<label>Hours" +
                  ara_resource_mode_hours.outerHTML +
                  "</label> <label>Tasks" +
                  ara_resource_mode_tasks.outerHTML +
                  "</label>",
                css: "resource-controls",
              },
            ],
          },
          {
            id: "resources",
            config: resourcePanelConfig,
            cols: [
              {
                view: "timeline",
                id: "resourceTimeline",
                bind: "resources",
                bindLinks: null,
                layers: resourceLayers,
                scrollX: "scrollHor",
                scrollY: "resourceVScroll",
              },
              { resizer: true, width: 1, group: "vertical" },
              {
                view: "grid",
                id: "resourceGrid",
                group: "grids",
                bind: "resources",
                scrollY: "resourceVScroll",
                width: gantt.config.ara_grid_width + 15,
                min_width: gantt.config.ara_grid_width,
              },
              { view: "scrollbar", id: "resourceVScroll", group: "vertical" },
            ],
          }
        );
      }

      gantt.config.ara_resources_store = gantt.createDatastore({
        name: "resources",
        initItem: function (item) {
          item.id = item.key || gantt.uid();
          return item;
        },
      });
      var tasksStore = gantt.getDatastore("task");
      tasksStore.attachEvent("onStoreUpdated", function (id, item, mode) {
        gantt.config.ara_resources_store.refresh();
      });
    }

        /**
     * ara_parse_gantt_data - Function to create dictionary to render the data
     * on the gantt view.
     * @return {type}  render dictionary
     */
    ara_parse_gantt_data() {
      var ara_render_data = {};
      var ara_data = [];
      var ara_links = [];
      var ara_gantt_fields = this.ara_gantt_arch;

      // Check for grouped data if not found then render task without grouped.
      if (!this.props.model.ksDataForGantt.groupedBy.length) {
        this.props.model.ksDataForGantt.records.forEach(
          function (each_task) {
            this.ara_data_update(
              each_task,
              ara_links,
              ara_data,
              ara_gantt_fields,
              false
            );
            if (each_task.ara_project_task_json) {
              var ara_project_task_data = JSON.parse(
                each_task.ara_project_task_json
              );
              ara_project_task_data.forEach(
                function (each_project_task) {
                  this.ara_project_task_data_update(
                    each_project_task,
                    ara_links,
                    ara_data,
                    each_task.id
                  );
                }.bind(this)
              );
            }
          }.bind(this)
        );
        ara_data.sort((a, b) => a.sequence - b.sequence);
        }
      // If Grouped data is available then render data with group by.
      if (this.props.model.ksDataForGantt.groupedBy.length) {
        return this.ara_render_data_group_by();
      }

      ara_render_data["data"] = ara_data;
      ara_render_data["links"] = ara_links;
      return ara_render_data;
    }

   ara_render_data_group_by () {

      var ara_data = [];
      var ara_links = [];
      var ara_render_data = {};
      var ara_id_list = [];
      var ara_gantt_fields = this.ara_gantt_arch;
      var ara_group_name = this.props.model.ksDataForGantt.groupedBy[0].split(':')[0]
      var ara_groupb_date = this.props.model.ksDataForGantt.groupedBy.length-1

      var ara_new_group_name = this.props.model.ksDataForGantt.groupedBy[ara_groupb_date].split(':')[0]
      if (this.props.model.ksDataForGantt.ara_group_by_records) {
        for (var group_index in this.props.model.ksDataForGantt.ara_group_by_records) {
          var parent_group_id = 0;
          var ara_group_by_dict = {};
          var each_group = this.props.model.ksDataForGantt.ara_group_by_records[group_index];
          // Multi level group-by
          // This will create a hierarchy for multi level group-by and have parent id for data.
          for (var group_lvl in this.props.model.ksDataForGantt.groupedBy) {

            if (this.ara_fieldDetail[ara_new_group_name].type == 'datetime') {
                var ara_date_con = this.props.model.ksDataForGantt.groupedBy[group_lvl].split(':')[0]
                var ara_project_id = this.props.model.ksDataForGantt.groupedBy[group_lvl]
                var vars = (Object.keys(each_group.__range)[0]).split(":")[0]
                var varz= Object.keys(each_group.__range)[0]

                if (this.props.model.ksDataForGantt.groupedBy.length > 1){
                    var ara_groupb_date = this.props.model.ksDataForGantt.groupedBy.length-2

                    var ara_new_project_id = this.props.model.ksDataForGantt.groupedBy[ara_groupb_date].split(':')[0]
                    if (this.ara_fieldDetail[ara_new_project_id].type == 'datetime') {
                    ara_new_project_id = ara_new_project_id.split(' ')[0]
                    }
                }
                else {
                var ara_groupb_date = this.props.model.ksDataForGantt.groupedBy.length-1
                    var ara_new_project_id = this.props.model.ksDataForGantt.groupedBy[ara_groupb_date].split(':')[0]
                }

//                var ara_new_project_id = this.props.model.ksDataForGantt.groupedBy[ara_groupb_date].split(':')[0]
                var sub_group_name = ara_date_con;

                var ara_each_group_sub_group = this.props.model.ksDataForGantt.groupedBy[group_lvl];
            }
            if (this.ara_fieldDetail[ara_new_group_name].type != 'datetime') {
                var ara_project_id = this.props.model.ksDataForGantt.groupedBy[0].split(':')[0]
                var sub_group_name = this.props.model.ksDataForGantt.groupedBy[group_lvl].split(':')[0];
                var ara_each_group_sub_group = this.props.model.ksDataForGantt.groupedBy[group_lvl];

                if (this.props.model.ksDataForGantt.groupedBy.length > 1){
                    var ara_groupb_date = this.props.model.ksDataForGantt.groupedBy.length-2

                    var ara_new_project_id = this.props.model.ksDataForGantt.groupedBy[ara_groupb_date].split(':')[0]
                    if (this.ara_fieldDetail[ara_new_project_id].type == 'datetime') {
                    ara_new_project_id = ara_new_project_id.split(' ')[0]
                    }
                }
                else {
                var ara_groupb_date = this.props.model.ksDataForGantt.groupedBy.length-1
                    var ara_new_project_id = this.props.model.ksDataForGantt.groupedBy[ara_groupb_date].split(':')[0]
                }
            }


            var sub_group;
            var sub_group_id;
            // First group is normal
            if (parseInt(group_lvl) < 1) {
              if (each_group[ara_each_group_sub_group])
                sub_group = Array.isArray(each_group[ara_each_group_sub_group])
                  ? each_group[ara_each_group_sub_group]
                  : each_group[ara_each_group_sub_group].toString();
              // Check if field type is selection
              if (this.ara_fieldDetail[sub_group_name].type == "selection") {
                sub_group = this.ara_get_stage_data(sub_group_name, sub_group);
              }
              if (sub_group) {
                ara_data.push({
                  id:
                    "group_" +
                    (typeof sub_group == "string" ? sub_group : sub_group[0]),
                  text: typeof sub_group == "string" ? sub_group : sub_group[1],
                  parent: parent_group_id,
                  ara_group_lvl: 1,
                  type: "project",
                  open: true,
                  planned_hours: each_group.planned_hours,
                });
                parent_group_id =
                  "group_" +
                  (typeof sub_group == "string" ? sub_group : sub_group[0]);
                ara_id_list.push(
                  "group_" +
                    (typeof sub_group == "string" ? sub_group : sub_group[0])
                );
              }
            }
            // Sub-group needs to be changed its ids to stop duplicate id.
            if (parseInt(group_lvl) > 0) {
              if (each_group[ara_each_group_sub_group])
                sub_group = Array.isArray(each_group[ara_each_group_sub_group])
                  ? each_group[ara_each_group_sub_group][1]
                  : each_group[ara_each_group_sub_group].toString();
              sub_group_id = Array.isArray(each_group[ara_each_group_sub_group])
                ? each_group[ara_each_group_sub_group][0]
                : each_group[ara_each_group_sub_group].toString();
              // Check if field type is selection
              if (this.ara_fieldDetail[sub_group_name].type == "selection") {
                sub_group = this.ara_get_stage_data(
                  ara_each_group_sub_group,
                  sub_group
                );
              }
              if (sub_group) {
                var new_id =
                  parent_group_id +
                  "_" +
                  sub_group[0] +
                  "_" +
                  sub_group_id.toString();
                ara_data.push({
                  id: new_id,
                  text: sub_group,
                  parent: parent_group_id,
                  ara_group_lvl: 1,
                  open: true,
                });
                ara_id_list.push(new_id);
                parent_group_id = new_id;
              }
            }

            if (sub_group) ara_group_by_dict[sub_group_name] = sub_group;
          }

          // From here needs to filter out data according for groups.
          for (var ara_task_index in this.props.model.ksDataForGantt.records) {
            var ara_each_task = this.props.model.ksDataForGantt.records[ara_task_index];
            var ara_render_check = true;
            if (ara_each_task[sub_group_name].length != 0) {

            if (this.ara_fieldDetail[ara_new_group_name].type != 'datetime') {

                if (this.ara_fieldDetail[ara_project_id].type != 'datetime') {

                 if(this.props.model.ksDataForGantt.groupedBy.length > 1) {
                    if ((ara_each_task[sub_group_name] == each_group[sub_group_name]) && (ara_each_task[ara_project_id][0] == each_group[ara_project_id][0])) {

                    for (var ara_check_group_index in ara_group_by_dict) {
                      var ara_check_group = ara_group_by_dict[ara_check_group_index];

                    }

                    // Assign data with to its group.
                    if (
                      this.ara_compare_group_by_data(
                        ara_each_task[sub_group_name],
                        each_group[sub_group_name]
                      )
                    )
                    {
                      if (!ara_id_list.includes(ara_each_task.id)) {
                        this.ara_data_update(
                          ara_each_task,
                          ara_links,
                          ara_data,
                          ara_gantt_fields,
                          parent_group_id
                        );
                        ara_id_list.push(ara_each_task.id);
                      }
                      if (ara_each_task.ara_project_task_json) {
                        var ara_project_task_data = JSON.parse(
                          ara_each_task.ara_project_task_json
                        );
                        ara_project_task_data.forEach(
                          function (each_project_task) {
                            this.ara_project_task_data_update(
                              each_project_task,
                              ara_links,
                              ara_data,
                              ara_each_task.id
                            );
                          }.bind(this)
                        );
                      }
                    }

                    }
                 }
                else {

                    if (ara_each_task[ara_project_id].length == 2) {
                            if (ara_each_task[ara_project_id][0] == each_group[ara_project_id][0]) {
                                for (var ara_check_group_index in ara_group_by_dict) {
                              var ara_check_group = ara_group_by_dict[ara_check_group_index];
                              //                            if (JSON.stringify(ara_check_group) != JSON.stringify(ara_each_task[ara_check_group_index])) {
                              //                                ara_render_check = false;
                              //                            }
                            }
                            //                        if (this.props.model.ksDataForGantt.groupedBy[group_lvl]==='user_ids'){
                            // var ara_parent = 0
                            // if (ara_each_task['ara_user_ids']) {
                            //     var ara_iterators = JSON.parse(ara_each_task['ara_user_ids'].replace(/'/g, '"'));
                            // }

                            // Assign data with to its group.
                            if (
                              this.ara_compare_group_by_data(
                                ara_each_task[sub_group_name],
                                each_group[sub_group_name]
                              )
                            )
                            {
                              if (!ara_id_list.includes(ara_each_task.id)) {
                                this.ara_data_update(
                                  ara_each_task,
                                  ara_links,
                                  ara_data,
                                  ara_gantt_fields,
                                  parent_group_id
                                );
                                ara_id_list.push(ara_each_task.id);
                              }
                              if (ara_each_task.ara_project_task_json) {
                                var ara_project_task_data = JSON.parse(
                                  ara_each_task.ara_project_task_json
                                );
                                ara_project_task_data.forEach(
                                  function (each_project_task) {
                                    this.ara_project_task_data_update(
                                      each_project_task,
                                      ara_links,
                                      ara_data,
                                      ara_each_task.id
                                    );
                                  }.bind(this)
                                );
                              }
                            }
                            }

                       }
                    else {
                            if (ara_each_task[ara_project_id] == each_group[ara_project_id]) {
                                for (var ara_check_group_index in ara_group_by_dict) {
                              var ara_check_group = ara_group_by_dict[ara_check_group_index];
                              //                            if (JSON.stringify(ara_check_group) != JSON.stringify(ara_each_task[ara_check_group_index])) {
                              //                                ara_render_check = false;
                              //                            }
                            }
                            //                        if (this.props.model.ksDataForGantt.groupedBy[group_lvl]==='user_ids'){
                            // var ara_parent = 0
                            // if (ara_each_task['ara_user_ids']) {
                            //     var ara_iterators = JSON.parse(ara_each_task['ara_user_ids'].replace(/'/g, '"'));
                            // }

                            // Assign data with to its group.
                            if (
                              this.ara_compare_group_by_data(
                                ara_each_task[sub_group_name],
                                each_group[sub_group_name]
                              )
                            )
                            {
                              if (!ara_id_list.includes(ara_each_task.id)) {
                                this.ara_data_update(
                                  ara_each_task,
                                  ara_links,
                                  ara_data,
                                  ara_gantt_fields,
                                  parent_group_id
                                );
                                ara_id_list.push(ara_each_task.id);
                              }
                              if (ara_each_task.ara_project_task_json) {
                                var ara_project_task_data = JSON.parse(
                                  ara_each_task.ara_project_task_json
                                );
                                ara_project_task_data.forEach(
                                  function (each_project_task) {
                                    this.ara_project_task_data_update(
                                      each_project_task,
                                      ara_links,
                                      ara_data,
                                      ara_each_task.id
                                    );
                                  }.bind(this)
                                );
                              }
                            }
                            }
                    }
                }

                }
                if (this.ara_fieldDetail[ara_project_id].type == 'datetime') {

                var vars = (Object.keys(each_group.__range)[0]).split(":")[0]
                var varz = Object.keys(each_group.__range)[0]

                if (each_group.__range[varz] != false)  {

                if (ara_each_task[vars] != false) {
                   if (ara_each_task[ara_new_group_name].length == 2){
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                                ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                ara_each_task[ara_new_group_name][0] == each_group[ara_new_group_name][0])
                    }
                   else {
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                               ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                ara_each_task[ara_new_group_name] == each_group[ara_new_group_name] && ara_each_task[ara_new_project_id] == each_group[ara_new_project_id])

                   }

                   }
                if (this.ara_fieldDetail[ara_new_project_id].type == 'datetime') {



                if (ara_each_task[vars] != false) {


                   if (ara_each_task[ara_new_group_name].length == 2){
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                                ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                ara_each_task[ara_new_group_name][0] == each_group[ara_new_group_name][0])
                    }
                   else {
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                               ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                ara_each_task[ara_new_group_name] == each_group[ara_new_group_name])

                   }

                   }
                   }

                }
                }

                if ( ara_date_tf_value == true) {
                    for (var ara_check_group_index in ara_group_by_dict) {
                      var ara_check_group = ara_group_by_dict[ara_check_group_index];

                    }
                    if ( ara_date_tf_value == true
                    ) { var ara_count = 1}
                    else {
                       var ara_count = 0
                    }
                    var new_sub_group_name = this.props.model.ksDataForGantt.groupedBy[group_lvl]

                    // Assign data with to its group.

                    if (this.ara_fieldDetail[ara_group_name].type == 'datetime') {
                        if (
                          this.ara_compare_group_range_data(
                            ara_count,
                          )
                        )
                        {
                          if (!ara_id_list.includes(ara_each_task.id)) {
                            this.ara_data_update(
                              ara_each_task,
                              ara_links,
                              ara_data,
                              ara_gantt_fields,
                              parent_group_id
                            );
                            ara_id_list.push(ara_each_task.id);
                          }
                          if (ara_each_task.ara_project_task_json) {
                            var ara_project_task_data = JSON.parse(
                              ara_each_task.ara_project_task_json
                            );
                            ara_project_task_data.forEach(
                              function (each_project_task) {
                                this.ara_project_task_data_update(
                                  each_project_task,
                                  ara_links,
                                  ara_data,
                                  ara_each_task.id
                                );
                              }.bind(this)
                            );
                          }
                        } }
            }

            }

            if (this.ara_fieldDetail[ara_new_group_name].type == 'datetime') {

            if (ara_each_task[vars] != false) {
             if (each_group.__range[varz] != false) {
                 if (ara_each_task[ara_group_name].length > 1) {
                     if(ara_each_task[ara_new_project_id].length == 2){
                         var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                            (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                            ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                            (ara_each_task[ara_new_project_id][0] == each_group[ara_new_project_id][0]) && (ara_each_task[ara_group_name][0] == each_group[ara_group_name][0]))
                     }
                    else {
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                                ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                (ara_each_task[ara_new_project_id] == each_group[ara_new_project_id]) && (ara_each_task[ara_group_name][0] == each_group[ara_group_name][0]))
                    }
                  }

                 else {
                     if(ara_each_task[ara_new_project_id].length == 2){
                       var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                            (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                            ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                            (ara_each_task[ara_new_project_id][0] == each_group[ara_new_project_id][0]) && (ara_each_task[ara_group_name] == each_group[ara_group_name]))
                         }
                     else {
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                                ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                (ara_each_task[ara_new_project_id] == each_group[ara_new_project_id]) && (ara_each_task[ara_group_name] == each_group[ara_group_name]))
                     }
                 }
                 if (this.ara_fieldDetail[ara_new_project_id].type == 'datetime') {
                     if(ara_each_task[ara_group_name].length == 2){
                         var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                            (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                            ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                            (ara_each_task[ara_group_name][0] == each_group[ara_group_name][0]))
                     }
                     else {
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&
                                (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                                ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]) &&
                                (ara_each_task[ara_group_name] == each_group[ara_group_name]))
                    }

                 }
                 if (this.ara_fieldDetail[ara_group_name].type == 'datetime') {
                        var ara_date_tf_value = (ara_each_task[vars].split(' ')[0] > each_group.__range[varz].from.split(' ')[0] &&

                        (ara_each_task[vars].split(' ')[0] <= each_group.__range[varz].to.split(' ')[0] ||
                        ara_each_task[vars].split(' ')[0] == each_group.__range[varz].to.split(' ')[0]))

                 }

             if ( ara_date_tf_value == true) {
                    for (var ara_check_group_index in ara_group_by_dict) {
                      var ara_check_group = ara_group_by_dict[ara_check_group_index];

                    }
                    if ( ara_date_tf_value == true
                    ) { var ara_count = 1}
                    else {
                       var ara_count = 0
                    }
                    var new_sub_group_name = this.props.model.ksDataForGantt.groupedBy[group_lvl]

                    // Assign data with to its group.

                    if (this.ara_fieldDetail[ara_new_group_name].type == 'datetime') {
            if (
              this.ara_compare_group_range_data(
                ara_count,
              )
            )
            {
              if (!ara_id_list.includes(ara_each_task.id)) {
                this.ara_data_update(
                  ara_each_task,
                  ara_links,
                  ara_data,
                  ara_gantt_fields,
                  parent_group_id
                );
                ara_id_list.push(ara_each_task.id);
              }
              if (ara_each_task.ara_project_task_json) {
                var ara_project_task_data = JSON.parse(
                  ara_each_task.ara_project_task_json
                );
                ara_project_task_data.forEach(
                  function (each_project_task) {
                    this.ara_project_task_data_update(
                      each_project_task,
                      ara_links,
                      ara_data,
                      ara_each_task.id
                    );
                  }.bind(this)
                );
              }
            } }
            }
             if (this.ara_fieldDetail[ara_group_name].type == 'datetime') {
             for (var ara_check_group_index in ara_group_by_dict) {
              var ara_check_group = ara_group_by_dict[ara_check_group_index];
            }
            if ( ara_date_tf_value == true
            ) { var ara_count = 1}
            else {
               var ara_count = 0
            }
            var new_sub_group_name = this.props.model.ksDataForGantt.groupedBy[group_lvl]

            // Assign data with to its group.
            if (this.ara_fieldDetail[ara_new_group_name].type != 'datetime') {
            if (
              this.ara_compare_group_by_data(
                ara_each_task[sub_group_name],
                each_group[new_sub_group_name]
              )
            )
            {
              if (!ara_id_list.includes(ara_each_task.id)) {
                this.ara_data_update(
                  ara_each_task,
                  ara_links,
                  ara_data,
                  ara_gantt_fields,
                  parent_group_id
                );
                ara_id_list.push(ara_each_task.id);
              }
              if (ara_each_task.ara_project_task_json) {
                var ara_project_task_data = JSON.parse(
                  ara_each_task.ara_project_task_json
                );
                ara_project_task_data.forEach(
                  function (each_project_task) {
                    this.ara_project_task_data_update(
                      each_project_task,
                      ara_links,
                      ara_data,
                      ara_each_task.id
                    );
                  }.bind(this)
                );
              }
            } }
            if (this.ara_fieldDetail[ara_new_group_name].type == 'datetime') {
            if (
              this.ara_compare_group_range_data(
                ara_count,

              )
            )
            {
              if (!ara_id_list.includes(ara_each_task.id)) {
                this.ara_data_update(
                  ara_each_task,
                  ara_links,
                  ara_data,
                  ara_gantt_fields,
                  parent_group_id
                );
                ara_id_list.push(ara_each_task.id);
              }
              if (ara_each_task.ara_project_task_json) {
                var ara_project_task_data = JSON.parse(
                  ara_each_task.ara_project_task_json
                );
                ara_project_task_data.forEach(
                  function (each_project_task) {
                    this.ara_project_task_data_update(
                      each_project_task,
                      ara_links,
                      ara_data,
                      ara_each_task.id
                    );
                  }.bind(this)
                );
              }
            } }

            }
          }
          }
          }
          }
          }
        }
      }
      ara_render_data["data"] = ara_data;
      ara_render_data["links"] = ara_links;
      return ara_render_data;
    }

    ara_compare_group_by_data(ara_applied_grouped, ara_current_record) {
      if (ara_applied_grouped && ara_current_record) {
        for (
          var ara_index = 0;
          ara_index < ara_current_record.length;
          ara_index++
        ) {
          if (ara_applied_grouped[ara_index] != ara_current_record[ara_index])
            return false;
          return true;
        }
      }
    }

    ara_compare_group_range_data(ara_count) {
      if (ara_count == 1) {
        return true;
      }
      else {
       return false;
      }
    }

    ara_full_screen_element() {
      gantt.ext.fullscreen.getFullscreenElement = function () {
        return document.getElementById("ara_main_gantt_container");
      };

      // Manage gantt view height before gantt expand.
      gantt.attachEvent(
        "onBeforeExpand",
        function () {
          $(".ara_gantt_view_content").height(window.outerHeight);
          return true;
        }.bind(this)
      );

      gantt.attachEvent(
        "onBeforeCollapse",
        function () {
          var ara_extra_space =
            $(".o_main_navbar").height() +
            $(".o_control_panel").height() +
            $(".ara_gantt_right_control").height();
          $(".ara_gantt_view_content").height(
            window.outerHeight - ara_extra_space
          );
          return true;
        }.bind(this)
      );
    }

    ara_control_panel_slider() {
      var ksScrollDuration = 300;

      // left-right buttons
      var ksLeftPaddle = document.getElementsByClassName("ara-left-paddle");
      var ksRightPaddle = document.getElementsByClassName("ara-right-paddle");

      // Total item and item size.
      var ksItemsLength = $(".ara-item").length;
      var ksItemSize = $(".ara-item").width();

      var ksPaddleMargin = 20;

      // Get slider div width.
      var ksGetMenuWrapperSize = function () {
        return $(".ara-menu-wrapper").outerWidth();
      };
      var ksMenuWrapperSize = ksGetMenuWrapperSize();

      // If window size is changed.
      $(window).on("resize", function () {
        ksMenuWrapperSize = ksGetMenuWrapperSize();
      });

      var ksMenuVisibleSize = ksMenuWrapperSize;

      // Total width of all menu items
      var ksGetMenuSize = function () {
        return ksItemsLength * ksItemSize + 60;
      };
      var ksMenuSize = ksGetMenuSize();
      var ksMenuInvisibleSize = ksMenuSize - ksMenuWrapperSize;

      var ksGetMenuPosition = function () {
        return $(".ara-menu").scrollLeft();
      };

      // Handle left-right paddle hide/show while scroll.
      $(".ara-menu").on("scroll", function () {
        ksMenuInvisibleSize = ksMenuSize - ksMenuWrapperSize;
        var ksMenuPosition = ksGetMenuPosition();
        var ksMenuEndOffset = ksMenuInvisibleSize - ksPaddleMargin;

        if (ksMenuPosition <= ksPaddleMargin) {
          $(ksLeftPaddle).addClass("hidden");
          $(ksRightPaddle).removeClass("hidden");
        } else if (ksMenuPosition < ksMenuEndOffset) {
          // show both paddles in the middle
          // Fixme: Need to be fixed this condition.
          $(ksLeftPaddle).removeClass("hidden");
          //                    $(ksRightPaddle).removeClass('hidden');
          $(ksRightPaddle).addClass("hidden");
        } else if (ksMenuPosition >= ksMenuEndOffset) {
          $(ksLeftPaddle).removeClass("hidden");
          $(ksRightPaddle).addClass("hidden");
        }
      });

      // Check visibility of the paddles.
      var ksMenuPosition_curr = ksGetMenuPosition();
      var ksMenuEndOffset_curr = ksMenuInvisibleSize - ksPaddleMargin;
      if (ksMenuPosition_curr > ksMenuEndOffset_curr) {
        $(ksLeftPaddle).addClass("hidden");
        $(ksRightPaddle).addClass("hidden");
      }

      $(ksRightPaddle).on("click", function () {
        var ksItemSize = $(".ara-item").width();
        var ksGetMenuSize = function () {
          return ksItemsLength * ksItemSize + ksItemSize * 2;
        };
        var ksMenuSize = ksGetMenuSize();
        var ksMenuWrapperSize = ksGetMenuWrapperSize();
        var ksMenuInvisibleSize = ksMenuSize - ksMenuWrapperSize;
        $(".ara-menu").animate(
          { scrollLeft: ksMenuInvisibleSize },
          ksScrollDuration
        );
      });

      $(ksLeftPaddle).on("click", function () {
        $(".ara-menu").animate({ scrollLeft: "0" }, ksScrollDuration);
      });
    }

    // todo format datetime
    ara_gantt_view_datetime_format () {
      gantt.config.ara_lang_datetime_format = localization.dateTimeFormat;
      gantt.ara_gantt_view_datetime_format = function (ara_input_datetime) {
        return formatDateTime(luxon.DateTime.fromJSDate(ara_input_datetime),{format:localization.dateTimeFormat})
      };
    }

     ara_handle_gantt_view_marker () {
      // Today Marker
      gantt.addMarker({
        start_date: new Date(),
        css: "today",
        text: "Today",
        title: gantt.ara_gantt_view_datetime_format(new Date()),
      });
      if (this.ara_project_start) {
        // Project Start Marker.
        gantt.addMarker({
          start_date: this.ksConversionUtcToLocal(
            parseDateTime(this.ara_project_start,localization.dateTimeFormat)
          ),
          css: "status_line",
          text: _t("Start"),
          title: gantt.ara_gantt_view_datetime_format(
            this.ksConversionUtcToLocal(parseDateTime(this.ara_project_start,localization.dateTimeFormat))
          ),
        });
      }
      if (this.ara_project_end) {
        // Project End Marker.
        gantt.addMarker({
          start_date: this.ksConversionUtcToLocal(parseDateTime(this.ara_project_end,localization.dateTimeFormat)),
          css: "status_line",
          text: _t("End"),
          title: gantt.ara_gantt_view_datetime_format(
            this.ksConversionUtcToLocal(parseDateTime(this.ara_project_end,localization.dateTimeFormat))
          ),
        });
      }
    }

    ara_disable_control_panel_buttons() {
      if (gantt.config.ara_disable_graph_overlay) {
        if (document.getElementById("ara_toggle_overlay")) {
          document.getElementById("ara_toggle_overlay").disabled = true;
        }
      }
    }

    ara_gantt_overlay_canvas() {
      function getChartScaleRange() {
        var tasksRange = gantt.getSubtaskDates();
        var cells = [];
        var scale = gantt.getScale();
        if (!tasksRange.start_date) {
          return scale.trace_x;
        }

        scale.trace_x.forEach(function (date) {
          if (date >= tasksRange.start_date && date <= tasksRange.end_date) {
            cells.push(date);
          }
        });
        return cells;
      }

      function getScalePaddings() {
        var scale = gantt.getScale();
        var dataRange = gantt.getSubtaskDates();

        var chartScale = getChartScaleRange();
        var newWidth = scale.col_width;
        var padding = {
          left: 0,
          right: 0,
        };

        if (dataRange.start_date) {
          var yScaleLabelsWidth = 48;
          // fine tune values in order to align chart with the scale range
          padding.left =
            gantt.posFromDate(dataRange.start_date) - yScaleLabelsWidth;
          padding.right =
            scale.full_width -
            gantt.posFromDate(dataRange.end_date) -
            yScaleLabelsWidth;
          padding.top = gantt.config.row_height - 12;
          padding.bottom = gantt.config.row_height - 12;
        }
        return padding;
      }

      function getProgressLine() {
        var tasks = gantt.getTaskByTime();
        var scale = gantt.getScale();
        var step = scale.unit;

        var timegrid = {};

        var totalDuration = 0;
        var today = new Date();
        gantt.eachTask(function (task) {
          if (gantt.isSummaryTask(task)) {
            return;
          }
          if (!task.duration) {
            return;
          }
          var currDate = gantt.date[scale.unit + "_start"](
            new Date(task.start_date)
          );
          while (currDate < task.end_date) {
            var date = currDate;
            currDate = gantt.date.add(currDate, 1, step);

            if (!gantt.isWorkTime({ date: date, task: task, unit: step })) {
              continue;
            }

            var timestamp = currDate.valueOf();
            if (!timegrid[timestamp]) {
              timegrid[timestamp] = {
                planned: 0,
                real: 0,
              };
            }

            timegrid[timestamp].planned += 1;
            if (date <= today) {
              timegrid[timestamp].real += 1 * (task.progress || 0);
            }

            totalDuration += 1;
          }
        });

        var cumulativePlannedDurations = [];
        var cumulativeRealDurations = [];
        var cumulativePredictedDurations = [];
        var totalPlanned = 0;
        var totalReal = 0;

        var chartScale = getChartScaleRange();
        var dailyRealProgress = -1;
        var totalPredictedProgress = 0;
        for (var i = 0; i < chartScale.length; i++) {
          var start = new Date(chartScale[i]);
          var end = gantt.date.add(start, 1, step);
          var cell = timegrid[start.valueOf()] || { planned: 0, real: 0 };
          totalPlanned = cell.planned + totalPlanned;

          cumulativePlannedDurations.push(totalPlanned);
          if (start <= today) {
            totalReal = (cell.real || 0) + totalReal;
            cumulativeRealDurations.push(totalReal);
            cumulativePredictedDurations.push(null);
          } else {
            if (dailyRealProgress < 0) {
              dailyRealProgress = totalReal / cumulativeRealDurations.length;
              totalPredictedProgress = totalReal;
              cumulativePredictedDurations.pop();
              cumulativePredictedDurations.push(totalPredictedProgress);
            }
            totalPredictedProgress += dailyRealProgress;
            cumulativePredictedDurations.push(totalPredictedProgress);
          }
        }

        for (var i = 0; i < cumulativePlannedDurations.length; i++) {
          cumulativePlannedDurations[i] = Math.round(
            (cumulativePlannedDurations[i] / totalPlanned) * 100
          );
          if (cumulativeRealDurations[i] !== undefined) {
            cumulativeRealDurations[i] = Math.round(
              (cumulativeRealDurations[i] / totalPlanned) * 100
            );
          }

          if (cumulativePredictedDurations[i] !== null) {
            cumulativePredictedDurations[i] = Math.round(
              (cumulativePredictedDurations[i] / totalPlanned) * 100
            );
          }
        }
        return {
          planned: cumulativePlannedDurations,
          real: cumulativeRealDurations,
          predicted: cumulativePredictedDurations,
        };
      }

      var myChart;
      var dateToStr = gantt.date.date_to_str("%F %j, %Y");
      var overlayControl = gantt.ext.overlay;
      var lineOverlay = overlayControl.addOverlay(
        function (container) {
          var scaleLabels = [];
          var chartScale = getChartScaleRange();
          chartScale.forEach(function (date) {
            scaleLabels.push(dateToStr(date));
          });
          var values = getProgressLine();

          // Condition to handle high data that prevent graph to render.
          if (values.planned.length > 1000) {
            this.displayNotification({
              message: _t(
                "We are not able to show graph for large duration, please change the view scale"
              ),
              type: "danger",
            });
            gantt.config.ara_overlay_result = false;
            return false;
          }

          var canvas = document.createElement("canvas");
          container.appendChild(canvas);
          canvas.style.height = container.offsetHeight + "px";
          canvas.style.width = container.offsetWidth + "px";

          var ctx = canvas.getContext("2d");
          if (myChart) {
            myChart.destroy();
          }
          myChart = new Chart(ctx, {
            type: "line",
            data: {
              datasets: [
                {
                  label: "Planned progress",
                  backgroundColor: "#001eff",
                  borderColor: "#001eff",
                  data: values.planned,
                  fill: false,
                  cubicInterpolationMode: "monotone",
                },
                {
                  label: "Real progress",
                  backgroundColor: "#ff5454",
                  borderColor: "#ff5454",
                  data: values.real,
                  fill: false,
                  cubicInterpolationMode: "monotone",
                },
                {
                  label: "Real progress (predicted)",
                  backgroundColor: "#ff5454",
                  borderColor: "#ff5454",
                  data: values.predicted,
                  borderDash: [5, 10],
                  fill: false,
                  cubicInterpolationMode: "monotone",
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              layout: {
                padding: getScalePaddings(),
              },
              onResize: function (chart, newSize) {
                var dataRange = gantt.getSubtaskDates();
                if (dataRange.start_date) {
                  // align chart with the scale range
                  chart.options.layout.padding = getScalePaddings();
                }
              },
              legend: {
                display: false,
              },
              tooltips: {
                mode: "index",
                intersect: false,
                callbacks: {
                  label: function (tooltipItem, data) {
                    var dataset = data.datasets[tooltipItem.datasetIndex];
                    return (
                      dataset.label +
                      ": " +
                      dataset.data[tooltipItem.index] +
                      "%"
                    );
                  },
                },
              },
              hover: {
                mode: "nearest",
                intersect: true,
              },
              scales: {
                xAxes: [
                  {
                    labels: scaleLabels,
                    gridLines: {
                      display: false,
                    },
                    ticks: {
                      display: false,
                    },
                  },
                  {
                    position: "top",
                    labels: scaleLabels,
                    gridLines: {
                      display: false,
                    },
                    ticks: {
                      display: false,
                    },
                  },
                ],
                yAxes: [
                  {
                    display: true,
                    gridLines: {
                      display: false,
                    },
                    ticks: {
                      display: true,
                      min: 0,
                      max: 100,
                      stepSize: 10,
                      callback: function (current) {
                        if (current > 100) {
                          return "";
                        }
                        return current + "%";
                      },
                    },
                  },
                  {
                    display: true,
                    position: "right",
                    gridLines: {
                      display: false,
                    },
                    ticks: {
                      display: true,
                      min: 0,
                      max: 100,
                      stepSize: 10,
                      callback: function (current) {
                        if (current > 100) {
                          return "";
                        }
                        return current + "%";
                      },
                    },
                  },
                ],
              },
            },
          });
          return canvas;
        }.bind(this)
      );

      gantt.config.ara_overlay_result = true;
      gantt.config.lineOverlay = lineOverlay;
    }

    ara_data_update(
      each_task,
      ara_links,
      ara_data,
      ara_gantt_fields,
      parent_group_id
    ) {
      if (each_task[ara_gantt_fields.ara_task_link]) {
        JSON.parse(each_task[ara_gantt_fields.ara_task_link]).forEach(
          (item, index) => {
            ara_links.push({
              id: item.id,
              source: item.source,
              target: item.target,
              type: item.type,
              lag:item.lag
            });
            gantt.config.ara_link_data.push({
              id: item.id,
              source: item.source,
              target: item.target,
              type: item.type,
              lag:item.lag
            });
          }
        );
      }

      var ara_resource_hours_available = {};
      if (each_task[ara_gantt_fields.ara_resource_hours_available])
        ara_resource_hours_available = JSON.parse(
          each_task[ara_gantt_fields.ara_resource_hours_available]
        );

      // Update task type.
      var ara_task_type = each_task[ara_gantt_fields.ara_task_type];
      if (ara_gantt_fields.ara_project_row) {
        ara_task_type = "project";
      }
      var ara_gantt_data = {
        id: each_task[ara_gantt_fields.ara_task_id],
        text: each_task[ara_gantt_fields.ara_task_name],
        planned_hours: each_task[ara_gantt_fields.planned_hours],
        color: each_task[ara_gantt_fields.ara_task_color]
          ? each_task[ara_gantt_fields.ara_task_color]
          : "#7C7BAD",
        start_date:
          this.ara_fieldDetail[ara_gantt_fields.ara_task_start_date].type == "date"
            ? (parseDate(each_task[ara_gantt_fields.ara_task_start_date],localization.dateFormat)).toJSDate()
            : this.ksConversionUtcToLocal(parseDateTime(each_task[ara_gantt_fields.ara_task_start_date],localization.dateTimeFormat)) ,
        end_date:
          this.ara_fieldDetail[ara_gantt_fields.ara_task_end_date].type == "date"
            ? (parseDate(each_task[ara_gantt_fields.ara_task_end_date],localization.dateFormat)).toJSDate()
            : this.ksConversionUtcToLocal(parseDateTime(each_task[ara_gantt_fields.ara_task_end_date],localization.dateTimeFormat)),

        mark_as_important: each_task[ara_gantt_fields.ara_mark_as_important],
        deadline: gantt.config.ara_toggle_deadline
          ? each_task[ara_gantt_fields.ara_task_deadline]
          : false,
        ara_deadline_tooltip: each_task[ara_gantt_fields.ara_task_deadline]
          ? (parseDateTime(each_task[ara_gantt_fields.ara_task_deadline],localization.dateTimeFormat)).toJSDate()
          : false,
        progress: each_task[ara_gantt_fields.ara_task_progress] / 100,
        ara_progress: each_task[ara_gantt_fields.ara_task_progress],
        ara_progress_enable: true,
        sequence: each_task[ara_gantt_fields.sequence],
        parent: each_task[ara_gantt_fields.ara_parent_task]
          ? each_task[ara_gantt_fields.ara_parent_task][0]
          : parent_group_id,
        //                'project_id': each_task.project_id,
        ara_allow_subtask: each_task[ara_gantt_fields.ara_allow_subtask],
        ara_schedule_mode: each_task[ara_gantt_fields.ara_schedule_mode],
        auto_scheduling:
          each_task[ara_gantt_fields.ara_schedule_mode] == "auto" ? true : false,
        constraint_type: each_task[ara_gantt_fields.ara_constraint_task_type]
          ? each_task[ara_gantt_fields.ara_constraint_task_type]
          : false,
        ara_constraint_type: each_task[ara_gantt_fields.ara_constraint_task_type]
          ? each_task[ara_gantt_fields.ara_constraint_task_type]
          : false,
        constraint_date: each_task[ara_gantt_fields.ara_constraint_task_date]
          ? this.ksConversionUtcToLocal(parseDateTime(each_task[ara_gantt_fields.ara_constraint_task_date],localization.dateTimeFormat))
          : false,
        constraint_date_enable: each_task[
          ara_gantt_fields.ara_constraint_task_date
        ]
          ? true
          : false,
        stage_id: this.ara_get_stage_data(
          ara_gantt_fields.ara_task_stage_id,
          each_task[ara_gantt_fields.ara_task_stage_id]
        ),
        unscheduled: each_task[ara_gantt_fields.ara_unschedule],
        ara_owner_task: each_task[ara_gantt_fields.ara_owner_task],
        user: each_task[ara_gantt_fields.ara_owner_task]
          ? each_task[ara_gantt_fields.ara_owner_task][0]
          : 0,
        resource_working_hours:
          each_task[ara_gantt_fields.ara_resource_hours_per_day],
        ara_resource_hours_available: ara_resource_hours_available,
        type: ara_task_type,
        create_date: this.ksConversionUtcToLocal(parseDateTime(each_task.create_date),localization.dateTimeFormat),
        ara_task_link_ids: each_task.ara_task_link_json,
        project_id: each_task[ara_gantt_fields.project_id],
        partner_id: each_task[ara_gantt_fields.partner_id],
        company_id: each_task[ara_gantt_fields.company_id],
        ara_enable_task_duration:
          each_task[ara_gantt_fields.ara_enable_task_duration],
        ara_task_no_drag: this.ara_compute_task_drag(each_task),
        ara_task_duration: each_task[ara_gantt_fields.ara_task_duration],
        open: true,
      };

      // Manage multiple users.
      if (
        ara_gantt_fields &&
        ara_gantt_fields.ara_owner_task &&
        this.ara_fieldDetail[ara_gantt_fields.ara_owner_task].type == "many2many"
      )
        ara_gantt_data["user"] = each_task[ara_gantt_fields.ara_owner_task];

//       Check if parent task is available then set add parent otherwise set to false.

      if (each_task.parent_id && !this.props.model.ksDataForGantt.KsAllTaskIds.includes(each_task.parent_id[0])){
        ara_gantt_data["parent"] = false
      }

      if (this.ara_export_field) {
        for (var index = 0; index <= this.ara_export_field.length; index++) {
          ara_gantt_data[this.ara_export_field[index]] =
            each_task[this.ara_export_field[index]];
        }
      }

      if (
        ara_gantt_data.start_date instanceof Date &&
        isFinite(ara_gantt_data.start_date) &&
        ara_gantt_data.end_date instanceof Date &&
        isFinite(ara_gantt_data.end_date)
      ) {
        ara_data.push(ara_gantt_data);
      } else {
        var record =this.props.model.ksDataForGantt.records.find(record => record.id === ara_gantt_data.id)
        if(!record.ara_tip){
        record.ara_tip=true
        gantt.message({
          type: "warning",
          text: _t(
            ara_gantt_data.text +
              " not shown due to start/end date is not found."
          ),
        });
      }

      }

      if (!gantt.config.ara_owner_task_list) {
        gantt.config.ara_owner_task_list = [
          { key: "0", label: "N/A", id: "0", text: "N/A" },
        ];
        gantt.config.ara_owner_task_dict = [];
      }
      if (
        each_task[ara_gantt_fields.ara_owner_task] &&
        each_task[ara_gantt_fields.ara_owner_task][0] &&
        gantt.config.ara_owner_task_dict.indexOf(
          each_task[ara_gantt_fields.ara_owner_task][0]
        ) < 0
      ) {
        gantt.config.ara_owner_task_dict.push(
          each_task[ara_gantt_fields.ara_owner_task][0]
        );
        if (each_task["ara_user_ids"]) {
          var ara_iterator = JSON.parse(
            each_task["ara_user_ids"].replace(/'/g, '"')
          );
          for (var i in ara_iterator) {
            gantt.config.ara_owner_task_list.push({
              key: ara_iterator[i][0],
              label: ara_iterator[i][1],
              id: ara_iterator[i][0],
              text: ara_iterator[i][1],
            });
          }
        } else {
          gantt.config.ara_owner_task_list.push({
            key: each_task[ara_gantt_fields.ara_owner_task][0],
            label: each_task[ara_gantt_fields.ara_owner_task][1],
            id: each_task[ara_gantt_fields.ara_owner_task][0],
            text: each_task[ara_gantt_fields.ara_owner_task][1],
          });
        }
      }
    }

    ara_compute_task_drag(each_task) {
      return false;
    }

    ara_get_stage_data(stage_field, stage_data) {
      if (stage_field && this.ara_fieldDetail[stage_field].type == "selection") {
        var ara_stage_str = undefined;
        this.ara_fieldDetail[stage_field].selection.forEach(function (
          selection_data
        ) {
          if (selection_data[0] == stage_data) {
            ara_stage_str = selection_data[1];
          }
        });
        return ara_stage_str;
      } else if (stage_data) {
        return stage_data;
      }
      return undefined;
    }

    ara_project_task_data_update(
      each_project_task,
      ara_links,
      ara_data,
      project_id
    ) {
      var ara_resource_hours_available = {};
      if (each_project_task.ara_resource_hours_available)
        ara_resource_hours_available = JSON.parse(
          each_project_task.ara_resource_hours_available
        );

      if (each_project_task.ara_task_link_json) {
        JSON.parse(each_project_task.ara_task_link_json).forEach(
          (item, index) => {
            ara_links.push({
              id: item.id,
              source: "task_" + item.source,
              target: "task_" + item.target,
              type: item.type,
              lag:item.lag
            });
            // dict to check to duplicate link.
            gantt.config.ara_link_data.push({
              id: item.id,
              source: item.source,
              target: item.target,
              type: item.type,
              lag:item.lag
            });
          }
        );
      }

      var ara_gantt_datas = {
        id: each_project_task.id,
        text: each_project_task.ara_task_name,
        color: each_project_task.ara_task_color
          ? each_project_task.ara_task_color
          : "#7C7BAD",
        start_date: this.ksConversionUtcToLocal(
         parseDateTime(each_project_task.ara_task_start_date,localization.dateTimeFormat)
        ),
        end_date: this.ksConversionUtcToLocal(
          parseDateTime(each_project_task.ara_task_end_date,localization.dateTimeFormat)
        ),
        parent: each_project_task.parent_id
          ? each_project_task.parent_id
          : project_id,
        mark_as_important: each_project_task.mark_as_important,
        deadline: gantt.config.ara_toggle_deadline
          ? each_project_task.deadline
          : false,
        ara_deadline_tooltip: each_project_task.deadline
          ? (parseDateTime(each_project_task.deadline,localization.dateTimeFormat)).toJSDate()
          : false,
        progress: each_project_task.progress / 100,
        ara_progress: each_project_task.progress,
        ara_progress_enable: false,
        sequence: each_project_task.sequence,
        ara_allow_subtask: each_project_task.ara_allow_subtask,
//                        'ara_allow_parent_task': each_project_task.ara_allow_subtask,
        ara_schedule_mode: each_project_task.ara_schedule_mode,
        auto_scheduling:
          each_project_task.ara_schedule_mode == "auto" ? true : false,
        constraint_type: each_project_task.constraint_type
          ? each_project_task.constraint_type
          : false,
        constraint_date: each_project_task.constraint_date
          ? this.ksConversionUtcToLocal(
              parseDateTime(each_project_task.constraint_date,localization.dateTimeFormat)
            )
          : false,
        constraint_date_enable: each_project_task.constraint_date
          ? true
          : false,
        stage_id: each_project_task.stage_id
          ? each_project_task.stage_id
          : undefined,
        unscheduled: each_project_task.unscheduled,
        resource_working_hours: each_project_task.resource_working_hours,
        ara_task_model: each_project_task.ara_task_model,
        ara_owner_task: each_project_task.ara_owner_task,
        user: each_project_task.ara_owner_task
          ? each_project_task.ara_owner_task[0]
          : 0,
        type: each_project_task.type,
        ara_resource_hours_available: ara_resource_hours_available,
        project_id: each_project_task.project_id,
        create_date: each_project_task.create_date? this.ksConversionUtcToLocal(
          parseDateTime(each_project_task.create_date,localization.dateTimeFormat)):false,
        project_id: each_project_task.project_id,
        ara_task_link_ids: each_project_task.ara_task_link_json,
        partner_id: each_project_task.partner_id,
        company_id: each_project_task.company_id,
        ara_enable_task_duration: each_project_task.ara_enable_task_duration,
        ara_task_duration: each_project_task.ara_task_duration,
        open: true,
      };
      // Manage multiple users.
      // if (
      //   each_project_task.ara_owner_task &&
      //   this.ara_fieldDetail[ara_owner_task].type == "many2many"
      // )
      //   ara_gantt_data["user"] = each_task[ara_gantt_fields.ara_owner_task];

      // Check if parent task is available then set add parent otherwise set to false.
      // if (!this.props.model.ksDataForGantt.KsAllTaskIds.includes(ara_gantt_datas.parent))
      //   ara_gantt_datas["parent"] = false;

      if (this.ara_export_field) {
        for (var index = 0; index <= this.ara_export_field.length; index++) {
          ara_gantt_datas[this.ara_export_field[index]] =
            each_task[this.ara_export_field[index]];
        }
      }

      if (
        ara_gantt_datas.start_date instanceof Date &&
        isFinite(ara_gantt_datas.start_date) &&
        ara_gantt_datas.end_date instanceof Date &&
        isFinite(ara_gantt_datas.end_date)
      ) {
        ara_data.push(ara_gantt_datas);
      } else {
        gantt.message({
          type: "warning",
          text: _t(
            ara_gantt_data.text +
              " not shown due to start/end date is not found."
          ),
        });
      }

      if (!gantt.config.ara_owner_task_list) {
        gantt.config.ara_owner_task_list = [
          { key: "0", label: "N/A", id: "0", text: "N/A" },
        ];
        gantt.config.ara_owner_task_dict = [];
      }
      if (
        each_project_task.ara_owner_task &&
        each_project_task.ara_owner_task[0] &&
        gantt.config.ara_owner_task_dict.indexOf(
          each_project_task.ara_owner_task[0]
        ) < 0
      ) {
        gantt.config.ara_owner_task_dict.push(
          each_project_task.ara_owner_task[0]
        );
        gantt.config.ara_owner_task_list.push({
          key: each_project_task.ara_owner_task[0],
          label: each_project_task.ara_owner_task[1],
          id: each_project_task.ara_owner_task[0],
          text: each_project_task.ara_owner_task[1],
        });
      }
    }

    ksConversionUtcToLocal(ksDate) {
      if (ksDate){
        const ara_date = ksDate.plus({minutes:ksDate.offset});
        return ara_date.toJSDate();
      }else{
        return false;
      }
      }

    _ksFullScreen(ev) {
      gantt.ext.fullscreen.toggle();
      if (!gantt.config.ara_is_fullscreen) {
        // enable full screen / Expand the screen.
        gantt.config.ara_is_fullscreen = true;
        gantt.config.ara_relative_fullscreen = true;
        ev.currentTarget.classList.remove("fa-expand");
        ev.currentTarget.classList.add("fa-compress");
        document.body.classList.add("ara_gantt_vertical");
      } else {
        // collapse the screen.
        gantt.config.ara_is_fullscreen = false;
        ev.currentTarget.classList.remove("fa-compress");
        ev.currentTarget.classList.add("fa-expand");
        document.body.classList.remove("ara_gantt_vertical");
      }
    }

    _ksSortGanttView(ev) {
      var ara_selected_value = ev.currentTarget.value;
      if (ara_selected_value) {
        if (ara_selected_value == "name_sort_asc") {
          gantt.sort(sortTaskNameAsc);

          function sortTaskNameAsc(a, b) {
            a = a.text;
            b = b.text;
            return a > b ? 1 : a < b ? -1 : 0;
          }
        } else if (ara_selected_value == "name_sort_desc") {
          gantt.sort(sortTaskNameDesc);

          function sortTaskNameDesc(a, b) {
            a = a.text;
            b = b.text;
            return a < b ? 1 : a > b ? -1 : 0;
          }
        } else if (ara_selected_value == "create_sort_asc") {
          gantt.sort(sortTaskCreateAsc);

          function sortTaskCreateAsc(a, b) {
            a = a.create_date;
            b = b.create_date;
            return a > b ? 1 : a < b ? -1 : 0;
          }
        } else if (ara_selected_value == "create_sort_desc") {
          gantt.sort(sortTaskCreateDesc);

          function sortTaskCreateDesc(a, b) {
            a = a.create_date;
            b = b.create_date;
            return a < b ? 1 : a > b ? -1 : 0;
          }
        } else if (ara_selected_value == "create_duration_asc") {
          gantt.sort(sortTaskDurationAsc);

          function sortTaskDurationAsc(a, b) {
            a = a.end_date - a.start_date;
            b = b.end_date - b.start_date;
            return a > b ? 1 : a < b ? -1 : 0;
          }
        } else if (ara_selected_value == "create_duration_desc") {
          gantt.sort(sortTaskDurationDesc);

          function sortTaskDurationDesc(a, b) {
            a = a.end_date - a.start_date;
            b = b.end_date - b.start_date;
            return a < b ? 1 : a > b ? -1 : 0;
          }
        } else {
          this.ara_gantt_layout();
          this._render();
        }
      }
    }

     _ksOnClickView(ev) {
      // Function to handle gantt view zoom level.
      // Disable graph overlay first.
      this.ara_disable_graph_overlay();
      gantt.ext.zoom.setLevel(ev.currentTarget.value);
    }

    ara_disable_graph_overlay () {
      var lineOverlay = gantt.config.lineOverlay;
      if (gantt.ext.overlay.isOverlayVisible(lineOverlay)) {
        gantt.config.readonly = false;
        gantt.ext.overlay.hideOverlay(lineOverlay);
        gantt.$root.classList.remove("overlay_visible");
        $("#ara_toggle_overlay").removeClass("ara_control_active");
      }
    }

    _ksCurrentTime (ev) {
      // Scroll to the current date time.
      gantt.showDate(new Date());
    }

    _ksRefreshGantt() {
      this.actionService.restore(this.actionService.currentController.jsId);
    }

     ara_enable_button(ev) {
      $(ev.currentTarget).addClass("ara_control_active");
    }

    ara_disable_button(ev) {
      $(ev.currentTarget).removeClass("ara_control_active");
    }

    _ksToggleResource(ev) {
      if (!gantt.config.ara_show_resource_panel) {
        gantt.config.ara_show_resource_panel = true;
        this.ara_enable_button(ev);
      } else {
        gantt.config.ara_show_resource_panel = false;
        this.ara_disable_button(ev);
      }

      this.ara_disable_graph_overlay();
      this.ara_gantt_layout();
      this._render();
      gantt.resetLayout();
      gantt.addTaskLayer(gantt.config.ara_task_extra_info);
      gantt.render();
      if (document.getElementById("ara_toggle_overlay"))
        document.getElementById("ara_toggle_overlay").disabled = true;
      Object.values(document.querySelectorAll(".ara-resource-mode")).map((item) => item.addEventListener("click",this._ksResourceMode.bind(this)));
    }
    _ksToggleOverlay(ev) {
      // Check if overlay is visible or not.
      var lineOverlay = gantt.config.lineOverlay;
      gantt.config.ara_overlay_result = true;
      if (gantt.ext.overlay.isOverlayVisible(lineOverlay)) {
        gantt.config.readonly = false;
        gantt.ext.overlay.hideOverlay(lineOverlay);
        gantt.$root.classList.remove("overlay_visible");
        this.ara_disable_button(ev);
      } else {
        gantt.config.readonly = true;
        gantt.ext.overlay.showOverlay(lineOverlay);
        gantt.$root.classList.add("overlay_visible");
        if (gantt.config.ara_overlay_result) {
          this.ara_enable_button(ev);
        } else {
          gantt.config.readonly = false;
          gantt.ext.overlay.hideOverlay(lineOverlay);
          gantt.$root.classList.remove("overlay_visible");
        }
      }

      // Check the current scale level of the view and set to again to work for graph overlay.
      var ara_current_scale_level = gantt.ext.zoom.getCurrentLevel();
      gantt.ext.zoom.setLevel(ara_current_scale_level);
    }

    _ksToggleNoOfDays(ev) {
      if (!gantt.config.ara_no_of_days) {
        gantt.config.ara_no_of_days = true;
        this.ara_enable_button(ev);
      } else {
        gantt.config.ara_no_of_days = false;
        this.ara_disable_button(ev);
      }
      gantt.render();
    }

    _ksToggleGrid(ev) {
      if (!gantt.config.ara_hide_grid_panel) {
        gantt.config.ara_hide_grid_panel = true;
        this.ara_enable_button(ev);
      } else {
        gantt.config.ara_hide_grid_panel = false;
        this.ara_disable_button(ev);
      }
      this.ara_disable_graph_overlay();
      this.ara_gantt_layout();
      this._render();
      gantt.resetLayout();
      gantt.addTaskLayer(gantt.config.ara_task_extra_info);
      gantt.render();
      if (document.getElementById("ara_toggle_overlay"))
        document.getElementById("ara_toggle_overlay").disabled = true;
    }
    _ksZoomToFit() {
      function getUnitsBetween(from, to, unit, step) {
        var start = new Date(from),
          end = new Date(to);
        var units = 0;
        while (start.valueOf() < end.valueOf()) {
          units++;
          start = gantt.date.add(start, step, unit);
        }
        return units;
      }

      var project = gantt.getSubtaskDates(),
        areaWidth = gantt.$task.offsetWidth,
        scaleConfigs = gantt.ext.zoom._levels;

      for (var i = 0; i < scaleConfigs.length; i++) {
        var columnCount = getUnitsBetween(
          project.start_date,
          project.end_date,
          scaleConfigs[i].scales[scaleConfigs[i].scales.length - 1].unit,
          scaleConfigs[i].scales[0].step
        );
        if ((columnCount + 2) * gantt.config.min_column_width <= areaWidth) {
          break;
        }
      }

      if (i == scaleConfigs.length) {
        i = i - 2;
      }
      this.ara_disable_graph_overlay();
      gantt.ext.zoom.setLevel(scaleConfigs[i + 1].name);
    }

    _ksToggleDeadline(ev) {
      if (!gantt.config.ara_toggle_deadline) {
        gantt.config.ara_toggle_deadline = true;
        this.ara_enable_button(ev);
      } else {
        gantt.config.ara_toggle_deadline = false;
        this.ara_disable_button(ev);
      }
      this.ara_gantt_layout();
      this._render();
    }

    _ksCriticalPath (ev) {
      if (!gantt.config.highlight_critical_path) {
        gantt.config.highlight_critical_path = true;
        this.ara_enable_button(ev);
      } else {
        gantt.config.highlight_critical_path = false;
        this.ara_disable_button(ev);
      }
      gantt.render();
    }

    _ksToggleDaysOff(ev) {
      if (!gantt.config.ara_enable_days_off) {
        gantt.config.ara_enable_days_off = true;
        this.ara_enable_button(ev);
      } else {
        gantt.config.ara_enable_days_off = false;
        this.ara_disable_button(ev);
      }
      gantt.render();
    }
    _ksResourceMode(ev){
        gantt.config.ara_resource_mode = ev.currentTarget.value;
      gantt.render();

    }
    ara_unmount_gantt(){
              gantt.clearAll();
      gantt.config.ara_attached_events.forEach((ara_event)=>{
         gantt.detachEvent(ara_event);
      });
      // close all active button on control panel.
      gantt.config.ara_no_of_days = false;
      gantt.config.ara_hide_grid_panel = false;
      gantt.config.ara_show_resource_panel = false;
      gantt.config.highlight_critical_path = false;
      gantt.config.ara_toggle_deadline = false;
      gantt.config.ara_enable_days_off = false;
      gantt.config.ara_hide_date = false;

    }

}
    ksGanttRenderer.template="ara_gantt_base.ara_gantt_content";

