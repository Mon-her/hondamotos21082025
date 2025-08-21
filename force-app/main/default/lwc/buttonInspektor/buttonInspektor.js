import { LightningElement, api, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import processListControlInspektor from '@salesforce/apex/PruebaControl.processListControlInspektor';
import { CloseActionScreenEvent } from 'lightning/actions';
import { CurrentPageReference } from 'lightning/navigation';

export default class ButtonInspektor extends LightningElement {
   @api recordId; // Salesforce lo inyecta si puede

    // Capturamos el recordId de la URL como plan B
    @wire(CurrentPageReference)
    getStateParameters(currentPageReference) {
        if (currentPageReference && !this.recordId) {
            this.recordId = currentPageReference.state.recordId;
            console.log('RecordId obtenido de URL:', this.recordId);
        }
    }

    connectedCallback() {
        // Esperamos un ciclo para asegurarnos de que recordId esté listo
        setTimeout(() => {
            console.log('RecordId final usado:', this.recordId);
            if (this.recordId) {
                this.runAction();
            } else {
                this.showToast('Error', 'No se pudo obtener el Record Id.', 'error');
                this.closeAction();
            }
        }, 0);
    }

    runAction() {
        processListControlInspektor({ recordId: this.recordId })
            .then(() => {
                this.showToast('Éxito', 'La acción se ejecutó correctamente.', 'success');
                this.closeAction();
            })
            .catch(error => {
                console.error('Error en la acción:', error);
                this.showToast('Error', 'Ocurrió un error al ejecutar la acción.', 'error');
                this.closeAction();
            });
    }

    showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    closeAction() {
        this.dispatchEvent(new CloseActionScreenEvent());
    }
}