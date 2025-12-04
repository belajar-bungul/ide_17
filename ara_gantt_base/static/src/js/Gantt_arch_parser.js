/** @odoo-module */

import { Field } from "@web/views/fields/field";
import { visitXML } from "@web/core/utils/xml";
import { stringToOrderBy } from "@web/search/utils/order_by";
import { archParseBoolean, getActiveActions, getDecoration, processButton } from "@web/views/utils";
import { encodeObjectForTemplate } from "@web/views/view_compiler";
import { combineModifiers } from "@web/model/relational_model/utils";
import { Widget } from "@web/views/widgets/widget";
import { _t } from "@web/core/l10n/translation";

const ara_get_gantt_no_field_attribute = [
        "ara_task_link_info",
        "ara_gantt_config",
        "ara_context",
        "ara_export_field",
];

export class ksGanttArchParser {
    parse(arch) {
        let ksRootNodeinfo;
        const ara_requiredFields = [];
        let popoverTemplate = null;

        visitXML(arch, (node) => {
            switch (node.tagName) {
                case "ara_gantt": {
                    ksRootNodeinfo = getInfoFromRootNode(node);
                    break;
                }
                case "field": {
                    const fieldName = node.getAttribute("name");
                     ara_requiredFields.push(fieldName);
                    break;
                }
                case "templates": {
                    popoverTemplate = node.querySelector("[t-name=gantt-popover]") || null;
                    if (popoverTemplate) {
                        popoverTemplate.removeAttribute("t-name");
                    }
                }
            }
        });

        return {
            ...ksRootNodeinfo,
            ara_requiredFields,
            popoverTemplate,
        };

    }
}
function getInfoFromRootNode(rootNode) {
    const attrs = {};
    for (const { name, value } of rootNode.attributes) {
        attrs[name] = value;
    }

    var ara_gantt_no_field = [...ara_get_gantt_no_field_attribute];
    var info = {};
    ara_gantt_no_field.forEach(
        function (field_info) {
          if (attrs[field_info]) {
            try {
              info[field_info] = JSON.parse(attrs[field_info]);

              if (field_info == "ara_context") {
                let ara_context_info = JSON.parse(attrs[field_info]);
                let ara_new_context = Object.assign(
                  {},
                  ara_context_info
                );
                info['ara_context'] = ara_new_context;
              }
              if (field_info == "ara_export_field") {
                info[field_info] = JSON.parse(attrs[field_info]);
              }
            } catch (err) {
              console.error(err);
            }
            delete attrs[field_info];
          }
        }
      );

    const { create: canCreate, delete: canDelete, edit: canEdit } = getActiveActions(rootNode);
    var ara_hide_links = attrs && attrs.ara_hide_links == "true" ? true : false;
      // If links is visible but task link data is not available then hide the link.
    if (!ara_hide_links && !attrs.ara_task_link) {
        ara_hide_links = true;
    }
    var ara_formViewId =  attrs.form_view_id ? parseInt(attrs.form_view_id, 10) : false;

    return{
        ara_isCreate:canCreate,
        canDelete,
        ara_isEdit:canEdit,
        createAction: attrs.on_create || null,
        ara_defaultGroupBy: attrs.default_group_by ? attrs.default_group_by.split(",") : [],
        ara_no_drag:attrs.ara_no_drag == "true" ? true : false,
        ara_hide_links : ara_hide_links,
        string: attrs.string || _t("Gantt View").toString(),
        ara_gantt_arch : attrs,
        ara_dialogViews : [[ara_formViewId, "form"]],
        date_deadline:attrs.date_deadline,
        name:attrs.name,
        info:info,
        formViewId: attrs.form_view_id ? parseInt(attrs.form_view_id, 10) : false,
        offset: attrs.offset,
        pagerLimit: attrs.groups_limit ? parseInt(attrs.groups_limit, 10) : null,
    };
}
