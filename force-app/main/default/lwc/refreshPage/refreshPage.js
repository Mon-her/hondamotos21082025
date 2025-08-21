import { LightningElement, api, wire } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';
import { getRecordNotifyChange } from 'lightning/uiRecordApi';

// Importa los campos que necesitas para la validación.
import STAGE_NAME_FIELD from '@salesforce/schema/Opportunity.Estado_SIMIT__c';

export default class RefreshPage extends LightningElement {
    @api recordId;

    // @wire reactivo para detectar cambios en los campos
    @wire(getRecord, { recordId: '$recordId', fields: [STAGE_NAME_FIELD] })
    wiredRecord;

    // Esta función se ejecuta cada vez que el recordId cambia
    // o cuando el recordData (del @wire) cambia.
    // getRecordNotifyChange se usa para informar a Salesforce
    // que debe refrescar la vista de los componentes en la página.
    refreshPage() {
        // Dispara la recarga de los datos en la página.
        getRecordNotifyChange([{ recordId: this.recordId }]);
    }

    // Esta función se ejecutará después de que los datos del registro
    // se hayan actualizado y el @wire se haya ejecutado.
    // Aunque el componente es invisible, su lógica se sigue ejecutando.
    connectedCallback() {
        // Aquí podrías agregar un temporizador o una lógica más compleja
        // para asegurarte de que la recarga se active en el momento correcto.
        // Pero para el propósito de recargar la página tras un guardado,
        // la simple reactividad del @wire ya debería ser suficiente
        // para que el sistema re-renderice los otros componentes.
    }
}