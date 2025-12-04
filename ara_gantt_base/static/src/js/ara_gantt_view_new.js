/** @odoo-module **/

import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { scrollSymbol } from "@web/webclient/actions/action_hook";
import { ControlPanel } from "@web/search/control_panel/control_panel";
import { KsGanttController } from "@ara_gantt_base/js/ara_gantt_controller_new";
import { ksGanttArchParser } from "@ara_gantt_base/js/Gantt_arch_parser";
import { ksGanttModel } from "@ara_gantt_base/js/ara_gantt_model_new";
import { ksGanttRenderer } from "@ara_gantt_base/js/ara_gantt_renderer_new"

//
const viewRegistry = registry.category("views");

export const KsGanttView = {
    type: "ara_gantt",
    display_name: _t("Gantt View"),
    icon: "fa fa-tasks",
    multiRecord: true,
    Controller:  KsGanttController,
    Renderer: ksGanttRenderer,
    Model: ksGanttModel,
    ArchParser: ksGanttArchParser,
    searchMenuTypes: ["filter", "groupBy", "favorite"],
    buttonTemplate: "ara_gantt_base.GanttView.Buttons",

    props: (genericProps, view, config) => {
        const modelParams = {};
//        let scrollPosition;
//        if (genericProps.state) {
//            scrollPosition = genericProps.state[scrollSymbol];
//            modelParams.metaData = genericProps.state.metaData;
//        } else {
            const { arch, fields, resModel } = genericProps;
            const parser = new view.ArchParser();
            const archInfo = parser.parse(arch);

            let formViewId = archInfo?.formViewId;
            if (!formViewId) {
                const formView = config.views.find((v) => v[1] === "form");
                if (formView) {
                    formViewId = formView[0];
                }
            }

            modelParams.metaData = {
                ...archInfo,
                fields,
                resModel,
                formViewId,
            };


        return {
            ...genericProps,
            modelParams,
            Model: view.Model,
            Renderer: view.Renderer,
            buttonTemplate: view.buttonTemplate,
//            scrollPosition,
        };
    },
};

viewRegistry.add("ara_gantt", KsGanttView);
