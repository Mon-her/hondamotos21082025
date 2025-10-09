//********************************************************************************
//*                                  ╔═╗ ┬ ╔╦╗                                   *
//*                                  ║  ┌┼─║║║                                   *
//*                                  ╚═╝└┘ ╩ ╩                                   *
//*                       ╔═╗╔═╗╔╗╔╔═╗╦ ╦╦ ╔╦╗╔═╗╔╗╔╔╦╗╔═╗                       *
//*                       ║  ║ ║║║║╚═╗║ ║║  ║ ╠═╣║║║ ║ ╚═╗                       *
//*                       ╚═╝╚═╝╝╚╝╚═╝╚═╝╩═╝╩ ╩ ╩╝╚╝ ╩ ╚═╝                       *
//* **************************************************************************** *
public with sharing class CallBtpRpa {

    // Clase interna para devolver un objeto con todas las credenciales
    public class Credential {
        public String irpa;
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
        @InvocableVariable(label='ID de la oportunidad' required=true)
        public Id recordId;
    }

    @InvocableMethod(label='Procesar Llamado de BTP RPA ' description='Realiza un llamado externo para procesar una consulta SIMIT.')
    public static List<CalloutResultWrapper> ProcessCallSIMIT(List<InputVariables> inputs) {
         // Obtener recordId
        ID recordId = inputs[0].recordId;
        // Crear un objeto con las variables del metodo CalloutResultWrappe
        CalloutResultWrapper wrapperResponse = new CalloutResultWrapper();
        // Crear instancia de objeto log para almacenar valores temporales
        Log_Consulta_SIMIT__c log = new Log_Consulta_SIMIT__c();

        try {
            // Construir documento de identidad asociado a la cuenta
            String document = GetDocuAccount(recordId);
            // Realizar llamado a servicio
            HttpResponse response = makeInfoCallout(document, recordId);
            // Obtener cuerpo de la respuesta
            String jsonString = response.getBody();
            
            // Obtener parametros de la respuesta para enviar a flujo
            wrapperResponse.statusCode = response.getStatusCode();
            wrapperResponse.body = response.getBody();

            System.debug('Respuesta codigo: ' + wrapperResponse.statusCode);
            System.debug('Respuesta servicio: ' + wrapperResponse.body);

            // Validar si fue exitosa la llamada a SIMIT
            if (response.getStatusCode() == 201) {
                // Convertir cuerpo de la respuesta en un mapa para poder tratarse
                Map<String, Object> responseBodyMap = (Map<String, Object>) JSON.deserializeUntyped(response.getBody());
                
                // Verificar si la clave del job existe para evitar errores
                if (responseBodyMap.containsKey('jobUid')) {
                    // Obtenemos el valor como un objecto y convertirlo a String
                    Object jobUidObject = responseBodyMap.get('jobUid');
                    String jobUid = String.valueOf(jobUidObject);
                    
                    // Presentar en consola el número de job 
                    System.debug('El ID del Job es: ' + jobUid);

                    // Almacenar isSuccess como true debido a que la consulta se pudo realizar y retornar el mensaje correspondiente
                    wrapperResponse.isSuccess = true;
                    wrapperResponse.message = 'Actividad de consulta programada, en cuanto finalice se actualizará el estado en el campo Estado SIMIT.';
                    
                    // Mapear valores devueltos por el servicio
                    log.Oportunidad__c         = recordId;
                    log.ID_JOB__c              = jobUid;
                    log.Fecha_Hora_Consulta__c = System.now();
                    //log.JSON_de_respuesta__c   = jsonString;

                    // Crear instancia de objeto oportunidad para almacenar el nuevo estado
                    Opportunity opp = new Opportunity(Id = recordId, Estado_SIMIT__c = 'Consulta SIMIT en proceso.');
                    update opp;
                }
            } else {
                // Almacenar isSuccess como false debido a que ocurrio un error en el llamado al servicio y devolver mensaje correspondiente
                wrapperResponse.isSuccess = false;
                wrapperResponse.message = 'Error interno: ' + response.getStatus();

                // Mapear valores devueltos por el servicio
                log.Oportunidad__c         = recordId;
                log.Fecha_Hora_Consulta__c = System.now();
                log.JSON_de_respuesta__c   = jsonString;
            }

        } catch (Exception e) {
            // Almacenar isSuccess como false debido a que ocurrio un error en el llamado al servicio y devolver mensaje correspondiente
            wrapperResponse.isSuccess = false;
            wrapperResponse.statusCode = 500;
            wrapperResponse.message = 'Error interno: ' + e.getMessage();

            // Mapear valores devueltos por el servicio
            log.Oportunidad__c         = recordId;
            log.Fecha_Hora_Consulta__c = System.now();
            log.JSON_de_respuesta__c   = 'Error interno: ' + e.getMessage();
        }
        // Almacenar valores de log 
        insert log;

        // Retornar variables a flujo con valores calculados
        return new List<CalloutResultWrapper>{wrapperResponse};
    }

    // Metodo para obtener documento de identidad de la cuenta
    private static String getDocuAccount(Id recordId) {
        // Obtener Id de la cuenta desde la oportunidad
        Opportunity OpportunityRecord = [SELECT Id, AccountId, Estado_SIMIT__c, Destinatario_Factura__c FROM Opportunity WHERE Id = :recordId LIMIT 1];

        System.debug('Cuenta destinatario factura: ' + OpportunityRecord);

        // Almacenar Id de la cuenta para consultar en el objeto oportunidad
        ID AccountId = OpportunityRecord.Destinatario_Factura__c;
        Account AccRecord = [SELECT Id, AM_Numero_de_documento__c FROM Account WHERE Id = : AccountId LIMIT 1];

        // Retornar documento
        return AccRecord.AM_Numero_de_documento__c;
    }

    // Metodo que realiza el llamado al servicio a SIMIT
    private static HttpResponse makeInfoCallout(String docum, Id recordId) {
        // Crear instancia de RestRequest 
        HttpRequest req = new HttpRequest();
        // Construir request
        Http http = new Http();

        // Llame al método de utilidad para obtener las credenciales
        CallBtpRpa.Credential credenciales = getCredential();

        // Use las variables de la clase de credenciales
        String irpa     = credenciales.irpa;

        // Named Credential "IRPA_API" maneja la URL base y el OAuth 2.0
        req.setEndpoint('callout:Name_Credential_BTP_RPA/runtime/v1/apiTriggers/5bb02d54-a0d8-4414-b4d9-35696bacc5dd/runs'); //Extraer Url alojada en una credencial nombrada
        req.setMethod('POST');
        req.setHeader('Content-Type', 'application/json');
        req.setHeader('irpa-api-key', irpa);

        // Construir el body
        Map<String, Object> bodyMap = new Map<String, Object>{
            'input' => new Map<String, Object>{
                'Input' => new Map<String, Object>{
                    'NumCedula' => docum,
                    'oportunidadSF' => recordId
                }
            }
        };
        
        // Pasar cuerpo al request
        req.setBody(JSON.serialize(bodyMap));

        // Retornar respuesta del servicio
        return http.send(req);
    }

    // Metodo para obtener credenciales para obtener token
    private static Credential getCredential () {
        // El nombre del metadato que contiene los valores de los campos
        String nombreRegistro = 'Valores_credenciales'; 

        // Accede a los valores del tipo de metadato personalizado
        ParametersServices__mdt credencialesMetadata = ParametersServices__mdt.getInstance(nombreRegistro);

        // Crea una nueva instancia de la clase interna y asigna los valores de credenciales
        Credential creds = new Credential();
        creds.irpa     = credencialesMetadata.irpa__c;

        return creds;
    }
  }