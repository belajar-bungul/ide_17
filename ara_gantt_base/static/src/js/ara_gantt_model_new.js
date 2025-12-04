/** @odoo-module **/

import { session } from "@web/session";
import { _t } from "@web/core/l10n/translation";
import { sprintf } from "@web/core/utils/strings";
import { formatFloat } from "@web/core/utils/numbers";
import { Model } from "@web/model/model";
import { Domain } from "@web/core/domain";
import {formatDate,formatDateTime,serializeDate, serializeDateTime} from "@web/core/l10n/dates";
import { localization } from "@web/core/l10n/localization";
import {parseDateTime,parseDate,} from "@web/core/l10n/dates";
import { x2ManyCommands } from "@web/core/orm_service";
import { registry } from "@web/core/registry";
import { groupBy, unique } from "@web/core/utils/arrays";
import { KeepLast, Mutex } from "@web/core/utils/concurrency";
import { jsonrpc } from "@web/core/network/rpc_service";
import { BlockUI } from "@web/core/ui/block_ui";


export class ksGanttModel extends Model{
    setup(params) {
        /** @type {Data} */
        this.data = {};
        this.ksDataForGantt = {}
        /** @type {MetaData} */
        this.metaData = params.metaData;

        this.searchParams = null;

        /** @type {Set<RowId>} */
        this.closedRows = new Set();

        // concurrency management
        this.keepLast = new KeepLast();
        /** @type {MetaData | null} */
        this._nextMetaData = null;
    }

    load(params) {
      this.searchParams = params;
      this.modelName = this.metaData.resModel;
      this.fields = this.metaData.fields;
      this.domain = params.domain;
      this.context = params.context;
      this.ara_export_field = this.metaData.info.ara_export_field;
      this.ara_requiredFields = this.metaData.ara_requiredFields;
      // Add arch fields.
      this.ara_gantt_arch = this.metaData.ara_gantt_arch;
      this.ara_gantt_link_info = this.metaData.info.ara_task_link_info
        ? this.metaData.info.ara_task_link_info
        : false;
      this.ara_defaultGroupBy = this.metaData.ara_defaultGroupBy
        ? this.metaData.ara_defaultGroupBy
        : [];
      if (!params.groupBy || !params.groupBy.length) {
        params.groupBy = this.ara_defaultGroupBy;
      }
      this.ksDataForGantt = {
        groupedBy: params.groupBy,
        name: this.metaData.name,
        fields: this.metaData.fields,
      };
      return this._ksComputeData().then(function () {
        return Promise.resolve();
      });
    }

    async ara_compute_data(){
        await this._ksComputeData();
        this.notify();
    }

    conversionToUTCTime(ksDate) {
     const ara_date = ksDate.minus({minutes:ksDate.offset});
     return formatDateTime(ara_date,{format:"yyyy-MM-dd HH:mm:ss"})
    }

       _ksComputeData() {

      var self = this;
      var KsFilter = this.domain;
      var ksGroupDefaultData;
      if (
        this.ksDataForGantt &&
        this.ksDataForGantt.groupedBy &&
        this.ksDataForGantt.groupedBy.length
      ) {
        // Remove date field group by.
//        this.ksDataForGantt.groupedBy[0] = this.ksDataForGantt.groupedBy[0].split(':')[0]

      // keeplast is used to handle the concurreny  problem because two requests are made to server//

        ksGroupDefaultData = jsonrpc("/web/dataset/call_kw",{
          model: this.modelName,
          method: "read_group",
          args:[KsFilter,this.ksFetchDefaultFields(),this.ksDataForGantt.groupedBy],
          kwargs:{
            context: $.extend({},true,this.context,{group_by: this.ksDataForGantt.groupedBy}),lazy: this.ksDataForGantt.groupedBy.length === 1
          }

        });
      }

      var ksDefaultData = jsonrpc("/web/dataset/call_kw",{
        model: this.modelName,
        method:"search_read",
        args:[KsFilter,this.ksFetchDefaultFields()],
        kwargs:{context: $.extend({},true,this.context,{group_by: this.ksDataForGantt.groupedBy}),}

      });
      return this.keepLast
        .add(Promise.all([ksGroupDefaultData, ksDefaultData]))
        .then(function (results) {
          self.ksDataForGantt.records = [];
          self.ksDataForGantt.KsAllTaskIds = [];
          var ksTasksRecord = [];

          // Set group_by_records data.
          if (results && results[0] && results[0].length) {
            self.ksDataForGantt.ara_group_by_records = results[0];
            ksTasksRecord = results[0];
          }
          // Set all task data.
          if (results && results[1]) {
            self.ksDataForGantt.records = results[1];
            ksTasksRecord = results[1];
          }

          // Get All Tasks IDs to verify task's parent.
          ksTasksRecord.forEach((element) => {
            self.ksDataForGantt.KsAllTaskIds.push(element.id);
          });
        });
    }
        ksFetchDefaultFields() {

      var ksRequireFiled = ["display_name"];
      var ara_fields_list = []
      if ("create" in this.ara_gantt_arch) {
        delete this.ara_gantt_arch["create"];
      }
      if ("ara_context" in this.ara_gantt_arch) {
        delete this.ara_gantt_arch["ara_context"];
      }
        if (this.ksDataForGantt.groupedBy.length !=0){
      for (var group_index in this.ksDataForGantt.groupedBy) {
      var ara_group_type = this.ksDataForGantt.groupedBy[group_index].split(':')[0]
      if (this.ksDataForGantt.fields[ara_group_type].type == 'datetime') {
       ara_fields_list.push(ara_group_type)
      }
      else {
       ara_fields_list.push(ara_group_type)
      }
      }
      }

      if (this.ksDataForGantt.groupedBy.length != 0){
        ksRequireFiled = ksRequireFiled.concat(
        ara_fields_list,
        Object.values(this.ara_gantt_arch)
      );
      }

      if (this.ksDataForGantt.groupedBy.length == 0){
      ksRequireFiled = ksRequireFiled.concat(
        this.ksDataForGantt.groupedBy,
        Object.values(this.ara_gantt_arch)
      );
      }
      ksRequireFiled = ksRequireFiled.filter(function (item) {
        return item != "ara_project_row";
      });
      // Adding create date to required data.
      if (ksRequireFiled.indexOf("create_date") < 0) {
        ksRequireFiled.push("create_date");
      }
      // Read field values which needs to export for json.
      if (this.ara_export_field && this.ara_export_field.length > 0) {
        ksRequireFiled = ksRequireFiled.concat(this.ara_export_field);
      }
      return [...new Set(ksRequireFiled)].sort()
//      return _.uniq(ksRequireFiled);
    }

    // Reload page on data change
    reload(ksAnyObj, ksGetObj) {
      if (ksGetObj.groupBy) {
        this.ksDataForGantt.groupedBy = ksGetObj.groupBy;
      }
      if (ksGetObj.domain) {
        this.domain = ksGetObj.domain;
      }
      return this._ksComputeData().then(function () {
        return Promise.resolve();
      });
    }

    // function to update the task.
    /**
     * Update task parent.
     */

    updateTask (data) {
      var ara_data_values = {};
      var id = data.id;
      var gantt_date_obj = gantt.date.str_to_date("%d-%m-%Y %h:%i");
      var date_start = gantt_date_obj(data.start_date);
      var date_end = gantt_date_obj(data.end_date);
      if (data.constraint_date && this.ara_gantt_arch.ara_constraint_task_date) {
        var constraint_date = gantt_date_obj(data.constraint_date);
        ara_data_values[this.ara_gantt_arch.ara_constraint_task_date] =
            this.conversionToUTCTime(luxon.DateTime.fromJSDate(constraint_date));
      }
      ara_data_values[this.ara_gantt_arch.ara_task_start_date] =
        this.fields[this.ara_gantt_arch.ara_task_start_date].type == "date"
          ? formatDate(luxon.DateTime.fromJSDate(date_start),{format:"yyyy-MM-dd"})
          : this.conversionToUTCTime(luxon.DateTime.fromJSDate(date_start));

      ara_data_values[this.ara_gantt_arch.ara_task_end_date] =
        this.fields[this.ara_gantt_arch.ara_task_end_date].type == "date"
          ? formatDate(luxon.DateTime.fromJSDate(date_end),{format:"yyyy-MM-dd"})
          : this.conversionToUTCTime(luxon.DateTime.fromJSDate(date_end));

      if (this.ara_gantt_arch.ara_constraint_task_type) {
        ara_data_values[this.ara_gantt_arch.ara_constraint_task_type] =
          data.constraint_type;
      }
      if (data.ara_task_model) {
        return this.ksUpdateProjectGanttTask(data);
      }
      return jsonrpc("/web/dataset/call_kw",{
        model: this.modelName,
        method: "write",
        args: [id, ara_data_values],
        kwargs:{}
      });
    }

    ksUpdateProjectGanttTask(data) {
      var id = parseInt(data.id.split("_")[1]);
      var ara_data_values = {};
      var gantt_date_obj = gantt.date.str_to_date("%d-%m-%Y %h:%i");
      var date_start = gantt_date_obj(data.start_date);
      var date_end = gantt_date_obj(data.end_date);

      if (data.constraint_date && this.ara_gantt_arch.ara_constraint_task_date) {
        var constraint_date = gantt_date_obj(data.constraint_date);
        ara_data_values["ara_constraint_task_date"] = this.conversionToUTCTime(
          luxon.DateTime.fromJSDate(constraint_date)
        );
      }

      ara_data_values["ara_start_datetime"] = this.conversionToUTCTime(
        luxon.DateTime.fromJSDate(date_start)
      );
      ara_data_values["ara_end_datetime"] = this.conversionToUTCTime(
        luxon.DateTime.fromJSDate(date_end)
      );
      if (data.ara_constraint_task_type) {
        ara_data_values["ara_constraint_task_type"] = data.constraint_type;
      }

      return jsonrpc("/web/dataset/call_kw",{
        model: data.ara_task_model,
        method: "write",
        args: [id, ara_data_values],
        kwargs:{}
      });
    }

    /**
     * Update task parent.
     */
    ksUpdateParent(data) {
      var ara_data_values = {};
      var id = data.id;
      ara_data_values["parent_id"] = data[this.ara_gantt_arch.ara_parent_task];

      return jsonrpc("/web/dataset/call_kw",{
        model: this.modelName,
        method: "write",
        args: [id, ara_data_values],
        kwargs:{}
      });
    }

    /*
     * Update Task Parent and Sequence.
     */
    ksUpdateParentSequence (data) {
      if (this.modelName == "project.project") {
        return false;
      }
       new BlockUI();
      return jsonrpc("/web/dataset/call_kw",{
        model: this.modelName,
        method: "ara_update_task_sequence",
        args: [data],
        kwargs:{}
      });
    }

    /**
     * Create task link.
     */
    ksCreateLink (data) {
      var create_dict = {
        ara_task_link_type: data.type,
        ara_lag_days:data.lag

      };
      if (this.modelName == "project.project") {
        create_dict["ara_source_task_id"] = parseInt(
          data.source.split("task_")[1]
        );
        create_dict["ara_target_task_id"] = parseInt(
          data.target.split("task_")[1]
        );
      } else {
        create_dict[this.ara_gantt_link_info.ara_link_source] = parseInt(
          data.source
        );
        create_dict[this.ara_gantt_link_info.ara_link_target] = parseInt(
          data.target
        );
      }
      return jsonrpc("/web/dataset/call_kw",{
        model: "ara.task.link",
        method: "create",
        args: [create_dict],
        kwargs:{}
      }).then(
        function (results) {
          // after create link update gantt link id.
          gantt.changeLinkId(this.id, results);
        }.bind(data)
      );
    }

    /**
     * Delete task link
     */
    ksDeleteLink(data) {
      return jsonrpc("/web/dataset/call_kw",{
        model: "ara.task.link",
        method: "unlink",
        args: [[data.id]],
        kwargs:{}
      });
    }
}