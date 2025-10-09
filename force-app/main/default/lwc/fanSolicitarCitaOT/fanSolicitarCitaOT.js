import { LightningElement, api, wire, track } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { getRecord } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { getRecordNotifyChange} from 'lightning/uiRecordApi';
import { CloseActionScreenEvent } from 'lightning/actions';

/** Apex methods from SolicitarCitaOT_controller */
    import search_contacto from '@salesforce/apex/SolicitarCitaOT_controller.searchContacto';
    import getRecentlyViewed_contacto from '@salesforce/apex/SolicitarCitaOT_controller.getRecentlyViewedContacto';
    import search_cuenta from '@salesforce/apex/SolicitarCitaOT_controller.searchCuenta';
    import getRecentlyViewed_cuenta from '@salesforce/apex/SolicitarCitaOT_controller.getRecentlyViewedCuenta';
    import setResponsables from '@salesforce/apex/SolicitarCitaOT_controller.guardarResponsables';
    import actualizarOrden from '@salesforce/apex/SolicitarCitaOT_controller.actualizarOrden';
    import getContactos from '@salesforce/apex/SolicitarCitaOT_controller.getContactos';
    import getContactosAseguradora from '@salesforce/apex/SolicitarCitaOT_controller.getContactosAseguradora';
    import getAccount from '@salesforce/apex/SolicitarCitaOT_controller.getCuenta';

//CAMPOS: WORK ORDER
    import NUM_OT from '@salesforce/schema/WorkOrder.WorkOrderNumber';
    import ATENCION_PRIORITARIA from '@salesforce/schema/WorkOrder.atencionPrioritaria__c';
    import RESP_PAGO from '@salesforce/schema/WorkOrder.responsablePago__c';
    import ASEGURADORA from '@salesforce/schema/WorkOrder.cuentaAseguradora__c';
    import CLASE_OT_DOC from '@salesforce/schema/WorkOrder.claseOT__c';
    import VEHICULO from '@salesforce/schema/WorkOrder.AssetId';
    import RESP_ASEGURADORA from '@salesforce/schema/WorkOrder.responsableAseguradora__c';
    import RESP_VEHICULO from '@salesforce/schema/WorkOrder.responsableVehiculo__c';
    import RESP_FACTURA from '@salesforce/schema/WorkOrder.responsableFacturar__c';
    import SERV_TERRITORY_ID from '@salesforce/schema/WorkOrder.ServiceTerritoryId';
    import DUR_TOTAL from '@salesforce/schema/WorkOrder.duracionTotal__c';
    import ID from '@salesforce/schema/WorkOrder.Id';
    const ALL_FIELDS_WO = [
        NUM_OT,
        ATENCION_PRIORITARIA,
        RESP_PAGO,
        ASEGURADORA,
        CLASE_OT_DOC,
        VEHICULO,
        RESP_ASEGURADORA,
        RESP_VEHICULO,
        RESP_FACTURA,
        SERV_TERRITORY_ID,
        DUR_TOTAL,
        ID
    ];    
//CAMPOS: ASSET (VEHÍCULO)    
    import FECHA_VENC_GF from '@salesforce/schema/Asset.fechaVencimientoGarantiaFabrica__c';
    import FECHA_VENC_GM from '@salesforce/schema/Asset.fechaVencimientoGarantiaMantto__c';
    import GARANTIA_FAB_ACTIVA from '@salesforce/schema/Asset.GarantiaActiva__c' //Campo creado para este LWC
    import GARANTIA_MTTO_ACTIVA from '@salesforce/schema/Asset.GarantiaMttoActiva__c' //Campo creado para este LWC    
    import PROPIETARIO from '@salesforce/schema/Asset.AccountId' //Campo creado para este LWC
    const ALL_FIELDS_ASSET = [
        FECHA_VENC_GF,
        FECHA_VENC_GM,
        GARANTIA_FAB_ACTIVA,
        GARANTIA_MTTO_ACTIVA,
        PROPIETARIO
    ];

const columnsContacto = [
    { label: 'First Name', fieldName: 'FirstName' },
    { label: 'Last Name', fieldName: 'LastName' },
    { label: 'Title', fieldName: 'Title' },
    { label: 'Phone', fieldName: 'Phone', type: 'phone' },
    { label: 'Email', fieldName: 'Email', type: 'email' },
];

export default class FanSolicitarCitaOT extends NavigationMixin(LightningElement) {
    columnsContacto = columnsContacto;
    @api saving = false;
    @api recordId;

    @track wo;
    @track cuenta;
    @track vehiculo;

    @track asignar_resp = false;
    @track atencion_prioritaria = false;
    @track resp_pago = false;
    @track resp_aseguradora = false;
    @track resp_vehiculo = false;
    @track resp_facturar = false;
    @track responsables = false;
    @track aplica_garantia = false;
    @track garantia_fab_vencida = false;
    @track garantia_mant_vencida = false;
    @track aviso_garantia = false;
    @track preguntar_resp_fact = false;
    @track mostrar_wo_upd = false;
    @track cuenta_juridica = false;
    @track por_siniestro = false;
    @track propietario_natural = false;
    @track ExistenContactosPropietario = false;
    @track ExistenContactosAseguradora = false;
    @track citaCreada = '';
    @track asset_id ='';
    @track contactos_propietario_juridico = '';
    @track contactos_cuentaAseguradora = '';
    @track respPagoIdSelected = '';
    @track respAseguradoraIdSelected = '';
    @track respVehiculoIdSelected = '';
    @track respVehCJ = '';
    @track respPagoCJ = '';
    @track respAseguradora = '';
    @track respFacturarIdSelected = '';
    @track respFacturarIdPropietario = '';
    @track respVehiculoIdPropietario = '';    
    @track cuentaId = '';
    @track cuenta_propietaria = '';
    @track cuenta_aseguradora = '';

    handleRowRespVehiculo(event) {
        const selectedRows = event.detail.selectedRows;
        console.log('handleRowRespVehiculo event.detail.config.value ' + event.detail.config.value);
        console.log('handleRowRespVehiculo selectedRows ' + selectedRows);
        this.respVehCJ = event.detail.config.value;
    }

    handleRowRespAseguradora(event){
        const selectedRows = event.detail.selectedRows;
        console.log('handleRowRespAseguradora event.detail.config.value ' + event.detail.config.value);
        console.log('handleRowRespAseguradora selectedRows ' + selectedRows);
        this.respAseguradora = event.detail.config.value;
    }

    handleRowRespPago(event){
        const selectedRows = event.detail.selectedRows;
        console.log('handleRowRespVehiculo event.detail.config.value ' + event.detail.config.value);
        console.log('handleRowRespVehiculo selectedRows ' + selectedRows);
        this.respPagoCJ = event.detail.config.value;
    }
    
    closeQuickAction(){
        this.dispatchEvent(new CloseActionScreenEvent());
    }
    
    disconnectedCallback() {
        // Resetting logic
        this.wo = '';
        this.vehiculo = '';
        console.log('Component disconnected');
    }

    @track prop_resp_fact = true;
    @track prop_resp_veh = true;

    get optionsSiNo() {
        return [
            { label: 'Si', value: 'si' },
            { label: 'No', value: 'no' },
        ];
    } 
    
    handleChangeSiNo_prop_resp_fact(event){
        const selectedOption = event.detail.value;
        console.log('Si o No: ' + selectedOption);
        if(selectedOption === 'no')
            this.prop_resp_fact = false;
        else{
            this.prop_resp_fact = true;
            this.respFacturarIdPropietario = this.vehiculo.propietario; //Responsable de factura es el propietario del vehículo
            console.log('this.respFacturarIdPropietario mismo propietario ' + this.respFacturarIdPropietario);
        }            
    }

    handleChangeSiNo_prop_resp_veh(event){
        const selectedOption = event.detail.value;
        console.log('Si o No: ' + selectedOption);
        if(selectedOption === 'no')
            this.prop_resp_veh = false;
        else{
            this.prop_resp_veh = true;
            this.respVehiculoIdPropietario = this.vehiculo.propietario; //Responsable de vehiculo es el propietario del vehículo
            console.log('respVehiculoIdPropietario 1 ' + this.respVehiculoIdPropietario);
        }            
    }    

    @wire(getRecord, { recordId: '$recordId', fields: ALL_FIELDS_WO })
    wiredWO({ error, data }) {
        if (data) {
            this.wo = {
                Num_OT: data.fields.WorkOrderNumber.value ,
                atencionPrioritaria: data.fields.atencionPrioritaria__c.value,
                responsablePago: data.fields.responsablePago__c.value,
                cuentaAseguradora: data.fields.cuentaAseguradora__c.value,
                claseOT: data.fields.claseOT__c.value,
                vehiculo: data.fields.AssetId.value,
                responsableAseguradora: data.fields.responsableAseguradora__c.value,
                responsableVehiculo: data.fields.responsableVehiculo__c.value,
                responsableFactura: data.fields.responsableFacturar__c.value,
                serviceTerritoryId: data.fields.ServiceTerritoryId.value,
                duracionTotal: data.fields.duracionTotal__c.value,
                id:data.fields.Id.value
            };
            console.log('wo ' +  JSON.stringify(this.wo));
            if(this.wo.atencionPrioritaria === 'Si'){
                this.atencion_prioritaria = true; 
                this.handleActualizarWO();
            }   

            if(this.wo.responsablePago !== '' && this.wo.responsablePago !== null && this.wo.responsablePago !== undefined){
                this.resp_pago = true;
                this.respPagoIdSelected = this.wo.responsablePago;
            }                

            if(this.wo.claseOT === 'CIV' || this.wo.claseOT === 'GEN' || this.wo.claseOT === 'GTN' || this.wo.claseOT === 'GUA')
                this.aplica_garantia = true;                
            
            if(this.wo.vehiculo !== '' && this.wo.vehiculo !== null && this.wo.vehiculo !== undefined)               
                    this.asset_id = this.wo.vehiculo; //en consecuencia se llama wire método getRecord Asset

            if(this.wo.cuentaAseguradora !== '' && this.wo.cuentaAseguradora !== null && this.wo.cuentaAseguradora !== undefined){
                this.cuenta_aseguradora = this.wo.cuentaAseguradora;
                this.por_siniestro = true;
            }                

            if(this.wo.responsableAseguradora !== '' && this.wo.responsableAseguradora !== null && this.wo.responsableAseguradora !== undefined){
                this.respAseguradoraIdSelected = this.wo.responsableAseguradora;
                this.resp_aseguradora = true;
            }
            if(this.wo.responsableVehiculo !== '' && this.wo.responsableVehiculo !== null && this.wo.responsableVehiculo !== undefined){
                this.respVehiculoIdSelected = this.wo.responsableVehiculo;
                this.resp_vehiculo = true;
            }
            if(this.wo.responsableFactura !== '' && this.wo.responsableFactura !== null && this.wo.responsableFactura !== undefined){
                this.respFacturarIdSelected = this.wo.responsableFactura;
                this.resp_facturar = true;
                this.preguntar_resp_fact = true;
            }
                
            if(this.resp_pago && this.resp_aseguradora && this.resp_vehiculo && this.resp_facturar){
                this.responsables = true; 
                this.handleActualizarWO();                               
            }
            
        } else if (error) {
            this.showToast('Error', this.errorMessage(error), 'error');
        }
    }

    @wire(getRecord, { recordId: '$asset_id', fields: ALL_FIELDS_ASSET })
    wiredASSET({ error, data }) {
        if (data) {
            this.vehiculo = {
                garantia_fabrica_activa: data.fields.GarantiaActiva__c.value, 
                fecha_vencimiento_gf: data.fields.fechaVencimientoGarantiaFabrica__c.value,
                garantia_mant_activa: data.fields.GarantiaMttoActiva__c.value,
                fecha_vencimiento_gm: data.fields.fechaVencimientoGarantiaMantto__c.value,
                propietario: data.fields.AccountId.value
            };
            console.log('vehiculo ' +  JSON.stringify(this.vehiculo));
            
            if(!this.vehiculo.garantia_fabrica_activa && this.vehiculo.fecha_vencimiento_gf != undefined && this.vehiculo.fecha_vencimiento_gf != null)
                    this.garantia_fab_vencida = true;

            if(!this.vehiculo.garantia_mant_activa && this.vehiculo.fecha_vencimiento_gm != undefined && this.vehiculo.fecha_vencimiento_gm != null)
                this.garantia_mant_vencida = true;

            if(this.aplica_garantia && (this.garantia_fab_vencida || this.garantia_mant_vencida))
                this.aviso_garantia = true;
            
            if(this.vehiculo.propietario != null)
                this.cuentaId = this.vehiculo.propietario;

            console.log('cuentaId '+ this.cuentaId);
            console.log('aviso_garantia ' +  this.aviso_garantia);
            console.log('aplica_garantia ' +  this.aplica_garantia);
            console.log('garantia_fab_vencida ' +  this.garantia_fab_vencida);
            console.log('garantia_mant_vencida ' +  this.garantia_mant_vencida);
        } else if (error) {
            this.showToast('Error', this.errorMessage(error), 'error');
        }        
    }

    @wire(getAccount,{AccountId:'$cuentaId'})
    wiredAccount({error,data}){
        if(data){ 
            console.log('data wiredAccount ' + JSON.stringify(data));
            this.cuenta = data;
            if(this.cuenta.RTCuenta__c ==="JURIDICO"){
                console.log('JURIDICO? ' + JSON.stringify(data));
                this.cuenta_juridica=true; 
                this.cuenta_propietaria = this.cuenta.Id;
            }else{
                this.propietario_natural = true;
                this.cuenta_propietaria = this.cuenta.PersonContactId;
            }
        }else if (error){
            console.log('error wiredAccount ' + JSON.stringify(error));
        }
    }

    @wire(getContactos,{cuenta_juridica:'$cuenta_juridica',AccountId:'$cuenta_propietaria'})
    wiredContactosPropietario({ error, data }){        
        if(data){   
            console.log('data wiredContactosPropietario ' + JSON.stringify(data));
            if(data!== null && data.length>0){
                this.contactos_propietario_juridico = data;
                this.ExistenContactosPropietario = true;
            }
        }else if (error){
            console.log('error wiredContactosPropietario ' + JSON.stringify(error));
        }
    }    

    @wire(getContactosAseguradora,{AccountId:'$cuenta_aseguradora'})
    wiredContactosAseguradora({ error, data }){        
        if(data){   
            console.log('data wiredContactosAseguradora ' + JSON.stringify(data));
            if(data!== null && data.length>0){
                this.contactos_cuentaAseguradora = data;
                this.ExistenContactosAseguradora = true;
            }
        }else if (error){
            console.log('error wiredContactosAseguradora ' + JSON.stringify(error));
        }
    }

    // Use alerts instead of toasts (LEX only) to notify user
    @api notifyViaAlerts = false;

    isMultiEntry = false;
    maxSelectionSize = 1;
    initialSelection = [
        {
            id: this.respPagoIdSelected,
            sObjectType: 'Contact',
            icon: 'standard:lightning_component',
            title: 'aquí iría nombre del contacto',
            subtitle: 'aquí email'
        }
    ];
    errors = [];
    recentlyViewed = [];
    /*newRecordOptions = [
        { value: 'Account', label: 'New Account' },
        { value: 'Opportunity', label: 'New Opportunity' },
        { value: 'Contact', label: 'New Contact'}
    ];*/

    /**
     * Loads recently viewed records and set them as default lookup search results (optional)
     */
    @wire(getRecentlyViewed_contacto)
    getRecentlyViewed_contacto({ data }) {
        if (data) {
            this.recentlyViewed = data;
            this.initLookupDefaultResults();
        }
    }

    @wire(getRecentlyViewed_cuenta)
    getRecentlyViewed_cuenta({ data }) {
        if (data) {
            this.recentlyViewed = data;
            this.initLookupDefaultResults();
        }
    }    

    connectedCallback() {
        console.log('connectedCallback ');
        this.initLookupDefaultResults();
    }

    /**
     * Initializes the lookup default results with a list of recently viewed records (optional)
     */
    initLookupDefaultResults() {
        // Make sure that the lookup is present and if so, set its default results
        const lookup = this.template.querySelector('c-lookup');
        if (lookup) {
            lookup.setDefaultResults(this.recentlyViewed);
        }
    }

    /**
     * Handles the lookup search event.
     * Calls the server to perform the search and returns the results to the lookup.
     * @param {event} event `search` event emitted by the lookup
     */
    async handleLookupSearch_Contacto(event) {
        const lookupElement = event.target;
        // Call Apex endpoint to search for records and pass results to the lookup
        try {
            const results = await search_contacto(event.detail);
            lookupElement.setSearchResults(results);
        } catch (error) {
            this.notifyUser('Lookup Error', 'An error occurred while searching with the lookup field.', 'error');
            // eslint-disable-next-line no-console
            console.error('Lookup error', JSON.stringify(error));
            this.errors = [error];
        }
    }

    /**
     * Handles the lookup search event.
     * Calls the server to perform the search and returns the results to the lookup.
     * @param {event} event `search` event emitted by the lookup
     */
    async handleLookupSearch_Cuenta(event) {
        const lookupElement = event.target;
        // Call Apex endpoint to search for records and pass results to the lookup
        try {
            const results = await search_cuenta(event.detail);
            lookupElement.setSearchResults(results);
        } catch (error) {
            this.notifyUser('Lookup Error', 'An error occurred while searching with the lookup field.', 'error');
            // eslint-disable-next-line no-console
            console.error('Lookup error', JSON.stringify(error));
            this.errors = [error];
        }
    }    

    /**
     * Handles the lookup selection change
     * @param {event} event `selectionchange` event emitted by the lookup.
     * The event contains the list of selected ids.
     */
    // eslint-disable-next-line no-unused-vars
    handleLookupSelectionChange_RespFacturar(event) {
        // Get the selected ids from the event (same interface as lightning-input-field) const selectedIds = event.detail;
        const selectedIds = event.detail;
        // Or, get the selection objects with ids, labels, icons... const selection = event.target.getSelection();
        // const selection = event.target.getSelection();

        this.respFacturarIdSelected = selectedIds;
    // TODO: do something with the lookup selection
        console.log('handleLookupSelectionChange_RespFacturar ' + this.respFacturarIdSelected );
 
        this.checkForErrors();
    }

    handleLookupSelectionChange_RespVehiculo(event) {
        // Get the selected ids from the event (same interface as lightning-input-field) const selectedIds = event.detail;
        const selectedIds = event.detail;
        // Or, get the selection objects with ids, labels, icons... const selection = event.target.getSelection();
        // const selection = event.target.getSelection();

        this.respVehiculoIdSelected = selectedIds;
    // TODO: do something with the lookup selection
        console.log('handleLookupSelectionChange_RespVehiculo ' + this.respVehiculoIdSelected );
 
        this.checkForErrors();
    }    

    // All functions below are part of the sample app form (not required by the lookup).

    handleLookupTypeChange(event) {
        this.initialSelection = [];
        this.errors = [];
        this.isMultiEntry = event.target.checked;
    }

    handleMaxSelectionSizeChange(event) {
        console.log('handleMaxSelectionSizeChange ' + event.target.value);
        this.maxSelectionSize = event.target.value;
    }

    handleClear() {
        this.initialSelection = [];
        this.errors = [];
    }

    handleFocus() {
        this.template.querySelector('c-lookup').focus();
    }

    checkForErrors() {
        this.errors = [];
        const selection = this.template.querySelector('c-lookup').getSelection();
        // Custom validation rule
        if (this.isMultiEntry && selection.length > this.maxSelectionSize) {
            this.errors.push({ message: `You may only select up to ${this.maxSelectionSize} items.` });
        }
        // Enforcing required field
        if (selection.length === 0) {
            this.errors.push({ message: 'Por favor seleccione un registro.' });
        }
    }

    notifyUser(title, message, variant) {
        if (this.notifyViaAlerts) {
            // Notify via alert
            // eslint-disable-next-line no-alert
            alert(`${title}\n${message}`);
        } else {
            // Notify via toast (only works in LEX)
            const toastEvent = new ShowToastEvent({ title, message, variant });
            this.dispatchEvent(toastEvent);
        }
    }  
    
    handlerAsignarResponsables(e){
        this.asignar_resp = true;
        var resp_fact_id = '';
            if(this.respFacturarIdPropietario!=null){
                resp_fact_id = this.respFacturarIdPropietario;
            }
            if(this.respFacturarIdSelected[0]!=='' && this.respFacturarIdSelected[0]!=="0" && this.respFacturarIdSelected[0]!==null && this.respFacturarIdSelected[0]!==undefined){
                resp_fact_id = this.respFacturarIdSelected[0];
            }
        console.log('responsable fact id: ' + resp_fact_id);
        
        var resp_pago_id = '';
        if(this.propietario_natural){
            resp_pago_id = this.cuenta_propietaria;//PersonContactId
        }else{
             resp_pago_id = this.respPagoCJ;
        }       
        console.log('responsable pago id: ' + resp_pago_id);
        
        var resp_ase_id = '';
        if(this.respAseguradora !== null)
            resp_ase_id = this.respAseguradora;

        console.log('responsable aseguradora id:'+ resp_ase_id);

        var resp_veh_id = '';        
        if(this.propietario_natural){
            if(this.respVehiculoIdPropietario!=null){
                resp_veh_id = this.cuenta_propietaria;//PersonContactId
            }
            if(this.respVehiculoIdSelected[0]!=='' && this.respVehiculoIdSelected[0]!=="0" && this.respVehiculoIdSelected[0]!==null && this.respVehiculoIdSelected[0]!==undefined){
                resp_veh_id = this.respVehiculoIdSelected[0];
            }                
        }else{
            resp_veh_id = this.respVehCJ;
        }
        console.log('responsable vehiculo id:'+ resp_veh_id);

        if((!this.resp_facturar && resp_fact_id === '') || (!this.resp_pago && resp_pago_id === '') || (!this.resp_aseguradora && this.por_siniestro && resp_ase_id === '') || (!this.resp_vehiculo && resp_veh_id === '')){
            this.notifyUser('Error', 'Debe asignar el(los) responsable(s)', 'error');
            this.asignar_resp = false;
            return;
        }else{
            setResponsables({respFactId:resp_fact_id,respPagoId: resp_pago_id,respAsegId:resp_ase_id,respVehId:resp_veh_id,otNumber: this.wo.Num_OT})
            .then(result => {
                console.log('result setResponsables ' + result);
                if(result){
                    this.responsables = true;
                    this.handleActualizarWO();
                }else{
                    this.notifyUser('Error', 'No se guardaron los responsables', 'error');
                    this.asignar_resp = false;
                }
            })
            .catch(error => {
                this.notifyUser('Error', 'No se guardaron los responsables brinde la siguiente información al administrador de sistema ' +JSON.stringify(error), 'error');
                this.asignar_resp = false;
            });
        }
    }
    
    handleActualizarWO(){
        const notifyChangeId = this.wo.id;
        this.saving = true;
        actualizarOrden({woId:this.wo.id})
        .then(result => {
            console.log('result actualizarOrden ' + result);
            if(result){                     
                this.mostrar_wo_upd = true;                    
                this.saving = false;
                this.closeQuickAction();
                //getRecordNotifyChange(notifyChangeId);
            }else{
                this.notifyUser('Error', 'No se actualizó WO', 'error');                
            }
        })
        .catch(error => {
            this.notifyUser('Error', 'No se actualizó WO, brinde la siguiente información al administrador de sistema ' +JSON.stringify(error), 'error');
        });
    }
}