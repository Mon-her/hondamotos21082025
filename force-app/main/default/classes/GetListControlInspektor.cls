//********************************************************************************
//*                                  ╔═╗ ┬ ╔╦╗                                   *
//*                                  ║  ┌┼─║║║                                   *
//*                                  ╚═╝└┘ ╩ ╩                                   *
//*                       ╔═╗╔═╗╔╗╔╔═╗╦ ╦╦ ╔╦╗╔═╗╔╗╔╔╦╗╔═╗                       *
//*                       ║  ║ ║║║║╚═╗║ ║║  ║ ╠═╣║║║ ║ ╚═╗                       *
//*                       ╚═╝╚═╝╝╚╝╚═╝╚═╝╩═╝╩ ╩ ╩╝╚╝ ╩ ╚═╝                       *
//* **************************************************************************** *
public with sharing class GetListControlInspektor {

    // Clase interna para devolver un objeto con todas las credenciales
    public class Credential {
        public String user;
        public String password;
    }

    // Metodo donde definir variables o parametros que podran ser invocados en el flujo de Salesforce
    public class CalloutResultWrapper {
        @InvocableVariable(label='¿Es exitoso?')
        public Boolean isSuccess;
        @InvocableVariable(label='Código de estado')
        public Integer statusCode;
        @InvocableVariable(label='Mensaje')
        public String message;
        @InvocableVariable(label='Cuerpo de la respuesta')
        public String body;
    }

    // Metodo donde definir la variable o parametro que va a recibir el valor del Id de un registro de Salesforce
    public class InputVariables {
        @InvocableVariable(label='ID de la cuenta' required=true)
        public Id recordId;
    }

    // Metodo para realizar el llamado al servicio web
    @InvocableMethod(label='Procesar Llamado de Inspektor' description='Realiza un llamado externo para procesar una consulta en inspektor.')
    public static List<CalloutResultWrapper> processListControlInspektor(List<InputVariables> inputs) {
        // Obtener recordId
        Id recordId = inputs[0].recordId;
        // Crear un objeto con las variables del metodo CalloutResultWrappe
        CalloutResultWrapper wrapperResponse = new CalloutResultWrapper();
        // Crear instancia de objeto cuenta para almacenar valores temporales
        Account accountRecord = new Account(Id = recordId);
        // Crear lista de tipo cuenta para los datos a actualizar (Se usa una lista por si en el futuro se procesan multiples registros)
        List<Account> accountsToUpdate = new List<Account>();
        // Inicializar boleano de si se encontro información relevante en la consulta
        Boolean isRelevantInfoFound = false;

        try {
            // Llamado al metodo donde se obtiene el token para acceder a inspektor
            String authToken = getAuthToken();

            // Validar si se pudo obtener el token
            if (String.isBlank(authToken)) {

                // Almacenar mensaje de error para retornar a flujo
                wrapperResponse.isSuccess = false;
                wrapperResponse.statusCode = 401;
                wrapperResponse.message = 'Error: No se pudo obtener el token de autenticación.';

                // Actualizar estado a Pendiente Validación Cumplimiento Posterior
                accountRecord.Politicas_Cumplimiento__c = 'Pendiente Validación Cumplimiento Posterior';

                // Agregar el registro a la lista si se le asignó un valor
                accountsToUpdate.add(accountRecord);
                // Actualizar registro de cuenta
                update accountsToUpdate;

                // Retornar respuesta
                return new List<CalloutResultWrapper>{wrapperResponse};
            }

            // Llamado al metodo donde se construye el cuerpo de la petición a inspektor
            String requestBody = createRecordDataPayload(recordId);

            // Llamado al metodo que realiza el llamado al servicio inspektor
            HttpResponse response = makeInfoCallout(authToken, requestBody);
            
            // Obtener estatus de la respuesta 
            wrapperResponse.statusCode = response.getStatusCode();

            // Obtener cuerpo de la respuesta 
            wrapperResponse.body = response.getBody();

            // Obtener codigo de estatus isSuccess de la respuesta en caso de ser exitoso
            //wrapperResponse.isSuccess = (response.getStatusCode() == 200); 

            // Validar si fue exitosa la llamada a inspektor 
            if (response.getStatusCode() == 200) {
                // Convertir cuerpo de la respuesta en un mapa para poder tratarse
                Map<String, Object> responseBodyMap = (Map<String, Object>) JSON.deserializeUntyped(response.getBody());
                // Obtener en una lista el valor de la etiqueta listas
                List<Object> listas = (List<Object>) responseBodyMap.get('listas');

                Integer idList;

                // Validar que listas no se encuentre vacia
                if (listas != null && !listas.isEmpty()) {
                    // Recorrer la lista 
                    for (Object listaItem : listas) {
                        // Convertir en mapa para poder tratar la lista de mejor manera
                        Map<String, Object> listaMap = (Map<String, Object>) listaItem;
                        
                        // Validar si existe la etiqueta idGrupoLista y si tiene un valor
                        if (listaMap.containsKey('idGrupoLista') && listaMap.get('idGrupoLista') != null) {
                            // Almacenar true si se encontro información en la etiqueta idGrupoLista
                            Object listIdObj = listaMap.get('idGrupoLista');
                            idList = (Integer) listIdObj;
                            isRelevantInfoFound = true;
                            break; // Salimos del bucle una vez que encontramos un valor
                        }
                    }
                }

                // Validar si se lleno isRelevantInfoFound
                if (isRelevantInfoFound) {
                    // Almacenar isSuccess como false debido a que se encontro información en la lista y devolver mensaje correspondiente
                    wrapperResponse.isSuccess = false;
                    wrapperResponse.message = 'Respuesta servicio Inspektor IdGrupoLista = ' + idList + '.';

                    // Actualizar estado a Pendiente Validación Cumplimiento
                    accountRecord.Politicas_Cumplimiento__c = 'Pendiente Validación Cumplimiento';
                } else {
                    // Almacenar isSuccess como true debido a que no se encontro información en la lista y devolver mensaje correspondiente
                    wrapperResponse.isSuccess = true;
                    wrapperResponse.message = 'Respuesta servicio Inspektor IdGrupoLista = 0.';

                    // Actualizar estado a Cliente Cumple con Política
                    accountRecord.Politicas_Cumplimiento__c = 'Cliente Cumple con Política';
                }
            } else {
                // Almacenar isSuccess como false debido a que ocurrio un error en el llamado al servicio y devolver mensaje correspondiente
                wrapperResponse.isSuccess = false;
                wrapperResponse.message = 'Error en el servicio externo: ' + response.getStatus();

                // Actualizar estado a Pendiente Validación Cumplimiento Posterior
                accountRecord.Politicas_Cumplimiento__c = 'Pendiente Validación Cumplimiento Posterior';
            }

        } catch (Exception e) {
            System.debug('Error en el proceso de llamada al servicio: ' + e.getMessage());
            // Almacenar isSuccess como false debido a que ocurrio un error en el llamado al servicio y devolver mensaje correspondiente
            wrapperResponse.isSuccess = false;
            wrapperResponse.statusCode = 500;
            wrapperResponse.message = 'Error interno: ' + e.getMessage();

            // Actualizar estado a Pendiente Validación Cumplimiento Posterior
            accountRecord.Politicas_Cumplimiento__c = 'Pendiente Validación Cumplimiento Posterior';
        }
        // Agregar el registro a la lista si se le asignó un valor
        accountsToUpdate.add(accountRecord);
        // Actualizar registro de cuenta
        update accountsToUpdate;

        // Retornar variables a flujo con valores calculados
        return new List<CalloutResultWrapper>{wrapperResponse};
    }

    // Metodo para obtener token de acceso a inspektor
    private static String getAuthToken() {
        // Crear instancia de RestRequest
        HttpRequest request = new HttpRequest();

        // Llame al método de utilidad para obtener las credenciales
        GetListControlInspektor.Credential credenciales = getCredential();

        // Use las variables de la clase de credenciales
        String user     = credenciales.user;
        String password = credenciales.password;

        // Crear mapa para enviarlo como JSON con credenciales
        Map<String, String> credencialesMap = new Map<String, String>();
        credencialesMap.put('user', user);
        credencialesMap.put('password', password);

        // Convertir JSON
        String requestBody = JSON.serialize(credencialesMap);
        System.debug('JSON cuerpo token' + requestBody);

        // Construir request
        request.setEndpoint('callout:Token_Inspektor');
        request.setMethod('POST');
        request.setHeader('Content-Type', 'application/json');
        request.setBody(requestBody);

        // Crear instancia de servicio http
        Http http = new Http();

        // Enviar request a servicio y recibir respuesta
        HttpResponse response = http.send(request);
        System.debug(response.getBody());

        // Validar estatus de respuesta
        if (response.getStatusCode() == 200) {
            // Convertir cuerpo de la respuesta en un mapa para poder tratarse
            Map<String, Object> tokenResponse = (Map<String, Object>) JSON.deserializeUntyped(response.getBody());
            
            // Validar que contenga el token
            if (tokenResponse.containsKey('token')) {
                // Almacenar token en un mapa para poder retornarlo
                Map<String, Object> tokenObject = (Map<String, Object>) tokenResponse.get('token');
                return (String) tokenObject.get('access_token');
            }
        }
        return null;
    }

    // Metodo donde se construye el cuerpo de la petición a inspektor
    private static String createRecordDataPayload(Id recordId) {
        // Consultar Documento de identidad de la cuenta
        Account inspektorRecord = [SELECT Id, AM_Numero_de_documento__c FROM Account WHERE Id = :recordId LIMIT 1];

        // Constuir mapa con atributos del cuerpo para enviar a la solicitud 
        Map<String, Object> payload = new Map<String, Object>();
        payload.put('tienePrioridad_4', true);
        payload.put('cantidadPalabras', '1');
        payload.put('identificacion', inspektorRecord.AM_Numero_de_documento__c);
        payload.put('nombre', '');

        // Retornar cuerpo de la solicitud en tipo JSON
        return JSON.serialize(payload);
    }
    
    // Metodo que realiza el llamado al servicio inspektor
    private static HttpResponse makeInfoCallout(String authToken, String requestBody) {
        // Crear instancia de RestRequest
        HttpRequest request = new HttpRequest();
        // Construir request
        request.setEndpoint('callout:Get_Info_Inspektor'); //Extraer Url alojada en una credencial nombrada
        request.setMethod('POST');
        request.setHeader('Content-Type', 'application/json');
        request.setHeader('Authorization', 'Bearer ' + authToken);
        request.setBody(requestBody);

        // Crear instancia de servicio http
        Http http = new Http();

        // Retornar respuesta del servicio
        return http.send(request);
    }

    // Metodo para obtener credenciales para obtener token
    private static Credential getCredential () {
        // El nombre del metadato que contiene los valores de los campos
        String nombreRegistro = 'Valores_credenciales'; 

        // Accede a los valores del tipo de metadato personalizado
        ParametersServices__mdt credencialesMetadata = ParametersServices__mdt.getInstance(nombreRegistro);

        // Crea una nueva instancia de la clase interna y asigna los valores de credenciales
        Credential creds = new Credential();
        creds.user    = credencialesMetadata.Usuario__c;
        creds.password = credencialesMetadata.Contrase_a__c;

        return creds;
    }
}