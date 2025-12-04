/* @odoo-module */

import { registry } from "@web/core/registry";
const { Component,useState,onWillUpdateProps } = owl;

export class ara_gantt_color_picker extends Component {
    setup() {
    }
    get ara_gantt_color_picker(){
        return this.props.record.data[this.props.name]
    }
        _ClickColor(ev){
            this.props.record.update({ [this.props.name]: ev.target.value })
         }
};
ara_gantt_color_picker.template = 'ara_gantt_color_picker';
export const color_component = {component:ara_gantt_color_picker}
registry.category("fields").add("ara_gantt_color_picker", color_component);
