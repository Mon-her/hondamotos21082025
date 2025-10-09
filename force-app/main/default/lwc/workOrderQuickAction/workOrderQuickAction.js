import { LightningElement, api, wire } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

// ALTERNATIVE FIELD REFERENCE SYNTAX
const NAME_FIELD = 'WorkOrder.Name';

export default class WorkOrderQuickAction extends LightningElement {
    @api recordId;
    workOrder;
    isLoading = true;

    @wire(getRecord, { 
        recordId: '$recordId', 
        fields: [NAME_FIELD] 
    })
    wiredWorkOrder({ error, data }) {
        if (data) {
            this.workOrder = {
                Name: data.fields.Name.value
            };
            this.isLoading = false;
        } else if (error) {
            this.showToast('Error', this.errorMessage(error), 'error');
            this.isLoading = false;
        }
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({
            title,
            message,
            variant
        }));
    }

    errorMessage(error) {
        if (Array.isArray(error.body)) {
            return error.body.map(e => e.message).join(', ');
        } else if (typeof error.body.message === 'string') {
            return error.body.message;
        }
        return 'Unknown error';
    }
}