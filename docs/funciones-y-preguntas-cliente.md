# Funciones de la aplicación y preguntas para el cliente

**Para qué sirve este documento:** repasar con The Jay Group, función por función, **cómo funciona hoy la demo** y **qué decidimos nosotros sin confirmación**. Con sus respuestas sabremos qué ajustar antes de usarla con residentes reales.

**Cómo usarlo en la reunión:**
- La **Parte A** es el inventario de lo que ya hace la aplicación. Sirve para enseñarla y para que el cliente diga qué sobra o qué falta.
- La **Parte B** tiene las preguntas, agrupadas por proceso. Cada bloque empieza con "**Hoy la demo hace…**", que es el supuesto que queremos validar. Cada pregunta lleva una prioridad:
  - **[Alta]**: sin la respuesta no se puede salir a producción, o puede tener implicaciones legales o de dinero.
  - **[Media]**: cambia cómo funciona un proceso.
  - **[Baja]**: textos, detalles o mejoras.
- La **Parte C** es una tabla con todos los valores que inventamos (precios, plazos, límites), para que el cliente los confirme o corrija.

Complementa a [docs/database/preguntas-cliente.md](database/preguntas-cliente.md), que cubre además el sitio público, Find a Home, brokers e importación desde ManageGo y Excel.

---

# Parte A. Inventario de funciones

## A.1 Portal de residentes (`/resident-portal`)

| # | Función | Qué puede hacer el residente | Estado |
|---|---|---|---|
| P1 | Inicio de sesión | Entrar con su correo (sin contraseña real) o con un botón de residente demo. "Recordarme" alarga la sesión. | Demo: sin proveedor de identidad real |
| P2 | Resumen (Overview) | Ver unidad, contrato, renta, autopay, saldo, próximas reservas, solicitudes recientes y anuncio destacado. | Funciona |
| P3 | Campana de avisos | Avisos de reservas, llaves, pagos y anuncios no leídos. | Funciona |
| P4 | Anuncios | Leer los anuncios de su edificio (y de su piso, si están segmentados). "View all" los marca como leídos. | Funciona |
| P5 | Pagos | Historial de pagos con tarjeta (llaves y reservas), recibos en PDF, renta y autopay del contrato. | La renta es un espejo demo, no se cobra |
| P6 | Llaves extra | Pedir llaves de apartamento, buzón o fob (1 a 4), pagar con tarjeta y seguir el estado hasta recogerlas. | Funciona con Stripe en modo prueba o simulador |
| P7 | Reservar espacios | Elegir espacio, fecha, hora, duración e invitados; ver precio y condiciones; aceptar el acuerdo de uso; poner una retención en la tarjeta. | Funciona |
| P8 | Mis reservas | Ver estado, cancelar y ver cuánto se reembolsa según la política de cancelación aceptada. | Funciona |
| P9 | Renovación de contrato | Ver la oferta, comparar plazos, aceptar o rechazar, elegir cómo firmar (firma electrónica, visita o subir PDF), pedir una visita, subir el contrato firmado, preguntar al manager, descargar el contrato y la cita en calendario (.ics). | Firma electrónica solo registrada, sin conexión con un proveedor |
| P10 | Documentos | Descargar documentos del edificio y privados de su contrato (enlaces que caducan en 60 s). | Funciona |
| P11 | Feedback | Calificar de 1 a 5 por tema, escribir un mensaje (hasta 1000 caracteres) y enviarlo con nombre o de forma anónima. | Funciona |
| P12 | Equipo del edificio | Ver manager, teléfono y correo del equipo. | Datos de ejemplo |

## A.2 Panel de staff (`/admin`)

| # | Función | Qué puede hacer el staff |
|---|---|---|
| S1 | Inicio de sesión | Entrar con un perfil demo o un correo `@jaygroupny.com`. Hay cuatro perfiles: Admin, Leasing manager, Front desk y Read only. |
| S2 | Overview | KPIs, tareas pendientes (aprobar reservas, preparar llaves, renovaciones), agenda de la semana, historial de renta y actividad reciente. |
| S3 | Residentes | Buscar y filtrar, exportar CSV, dar de alta a mano, importar CSV (con archivo de ejemplo). |
| S4 | Ficha del hogar | Siete pestañas por contrato. Desde aquí: editar datos, activar o desactivar el acceso al portal, reenviar invitación, enviar mensaje, cambiar el estado del contrato, activar o desactivar autopay, subir documentos privados y **"View as resident"** (abrir el portal real del residente en solo lectura). |
| S5 | Edificios y unidades | Tarjetas por edificio, cuadrícula de unidades y edición de los datos del edificio. |
| S6 | Libro de renta | Ver cargos por mes, registrar pagos, enviar recordatorios, condonar recargos con motivo, revisar recargos y exportar CSV. |
| S7 | Pagos con tarjeta | Ver pagos, reembolsar total o parcialmente, expirar un checkout y marcar disputas como revisadas. |
| S8 | Reservas | Lista o calendario semanal; aprobar (cobra la retención), rechazar (la libera) o cancelar; checklist y notas internas; liberar retenciones vencidas. |
| S9 | Llaves extra | Tablero por estado: preparar, marcar "lista para recoger", registrar quién la recogió (alguien del hogar), reembolsar y anotar. Plazo en días hábiles. |
| S10 | Renovaciones | Pipeline o tabla de contratos por vencer; crear oferta (sugerencias de +3 % y +5 %); recordatorios; registrar envío y firmas de firma electrónica; confirmar o proponer visita; aprobar la subida o pedir cambios; contrafirmar; responder preguntas. |
| S11 | Anuncios | Crear, programar, segmentar por edificio y piso, destacar (solo uno a la vez), enviar por correo, archivar, con vista previa. |
| S12 | Documentos | Documentos de edificio o de contrato: subir PDF, reemplazar (nueva versión), ocultar, etiquetar y descargar. |
| S13 | Feedback | Bandeja con estados, responder (no se puede si es anónimo) y estadísticas por tema. |
| S14 | Espacios y precios | Activar o desactivar espacios, crear versiones de precio y de acuerdo (PDF), bloquear o desbloquear fechas. |
| S15 | Outbox | Ver los correos que la aplicación enviaría. Hoy **no se envía nada**. |
| S16 | Auditoría | Quién hizo qué y cuándo, con filtros y exportación CSV. No se puede borrar. |
| S17 | Configuración | Lista de staff, políticas (precios, plazos, recargos), modo de pagos y plantillas de correo. |
| S18 | Demo tools | Reiniciar la demo, expirar retenciones, generar solicitudes de prueba, simular una disputa y avanzar el reloj de la demo. Solo existe en modo demo. |

## A.3 Funciones del sistema (sin pantalla propia)

| # | Función | Qué hace |
|---|---|---|
| X1 | Base de datos compartida | El portal y el panel usan los mismos datos en Supabase. |
| X2 | Archivos privados | PDF e imágenes en un almacenamiento privado; descargas con enlaces de 60 segundos; tamaño y tipo de archivo verificados. |
| X3 | Pagos | Stripe en modo prueba o un simulador; retención de tarjeta para reservas y cobro inmediato para llaves; reembolsos. |
| X4 | Auditoría y outbox | Cada acción queda registrada; los correos se guardan sin enviarse. |
| X5 | Reloj de la demo | Una fecha "de hoy" común que solo avanza. Sirve para probar vencimientos, cargos de renta y anuncios programados. |

---

# Parte B. Preguntas por proceso

## B.1 Alcance general

**Hoy la demo hace:** usa edificios, residentes y contratos ficticios, y trata el portal como **fuente propia** de reservas, llaves, renovaciones, documentos y anuncios. Contratos, residentes y renta se suponen copiados de otro sistema.

1. **[Alta]** ¿Qué edificios entran en el portal al lanzar? ¿Todos a la vez o un piloto (por ejemplo, solo The Fleet Brooklyn)?
2. **[Alta]** ¿Cuál es el sistema oficial de residentes, contratos y renta: ManageGo, Excel u otro? ¿El portal solo **muestra** esos datos o también puede **modificarlos**?
3. **[Alta]** ¿Cada cuánto deben actualizarse en el portal los datos de ese sistema (una vez al día, en tiempo real, a mano)?
4. **[Media]** ¿Cuántos residentes y empleados usarían el sistema aproximadamente?
5. **[Media]** ¿La interfaz debe estar solo en inglés o también en español u otros idiomas?
6. **[Media]** ¿Hay algún proceso que hoy hagan por correo, teléfono o papel y que quieran que el portal reemplace y no esté en la Parte A?
7. **[Baja]** ¿Alguna función de la Parte A no la usarían nunca y conviene quitarla?

## B.2 Acceso de residentes

**Hoy la demo hace:** el residente entra con su correo sin contraseña. Cada contrato tiene un titular y co-residentes, y todos ven lo mismo del contrato. Un residente pertenece a un solo contrato.

8. **[Alta]** ¿Cómo debe entrar el residente de verdad: contraseña, enlace mágico por correo, código por SMS o la cuenta de ManageGo?
9. **[Alta]** ¿Quién da de alta a un residente en el portal? ¿Se invita automáticamente al firmar el contrato o lo hace el staff?
10. **[Alta]** ¿Los co-residentes (pareja, compañeros de piso) tienen cuenta propia? ¿Ven lo mismo que el titular: renta, pagos, documentos, renovación?
11. **[Media]** ¿Puede un residente tener más de un contrato a la vez (dos unidades, un parking, un trastero)?
12. **[Media]** Cuando un residente se muda, ¿cuánto tiempo conserva el acceso para descargar recibos y documentos?
13. **[Media]** ¿Los menores o los ocupantes que no firman el contrato deben aparecer?

## B.3 Acceso del staff y permisos

**Hoy la demo hace:** cuatro roles. Admin hace todo. El manager hace todo menos configuración y demo, solo en sus edificios. El front desk solo gestiona llaves y no ve el feedback anónimo. Read only solo mira. "View as resident" lo pueden usar admin y manager.

14. **[Alta]** ¿Qué puestos hay realmente (manager, leasing, front desk, portero, mantenimiento, contabilidad, dirección) y qué puede hacer cada uno?
15. **[Alta]** ¿Quién puede **reembolsar dinero**? ¿Hace falta una segunda aprobación a partir de cierto importe?
16. **[Alta]** ¿Con qué cuentas entra el staff: Microsoft 365, Google Workspace u otra?
17. **[Media]** ¿Un empleado puede trabajar en varios edificios? ¿Quién decide a qué edificios accede?
18. **[Media]** ¿Les parece correcto que el staff pueda ver el portal "como el residente" (solo lectura y auditado)? ¿Quién debería poder hacerlo?
19. **[Media]** ¿Quién debe poder ver la auditoría, el outbox y el feedback anónimo?
20. **[Baja]** ¿Necesitan que el staff reciba avisos (correo o notificación) cuando hay algo pendiente de aprobar?

## B.4 Llaves extra

**Hoy la demo hace:** tres tipos (apartamento, buzón, fob), $25 por unidad, máximo 4 por pedido, pago inmediato con tarjeta. El staff tiene 2 días hábiles para prepararlas. Las recoge alguien del mismo contrato, y el staff anota el nombre.

21. **[Alta]** ¿Qué tipos de llave se pueden pedir en cada edificio? ¿Algunos edificios usan tarjetas, códigos o llaves electrónicas?
22. **[Alta]** ¿Precio por tipo y por edificio? ¿Es el mismo para una llave perdida que para una copia adicional?
23. **[Media]** ¿Cuántas llaves puede pedir un residente por pedido y en total? ¿Hay un máximo de fobs por unidad (por seguridad)?
24. **[Media]** ¿Cuántos días hábiles tarda realmente prepararlas? ¿Qué días cuentan (feriados de Nueva York)?
25. **[Media]** ¿Quién puede recoger las llaves? ¿Se pide identificación? ¿Puede recogerlas otra persona con autorización?
26. **[Media]** ¿Cuándo se reembolsa un pedido (cancelación, no hay stock, error)? ¿Total o parcial?
27. **[Baja]** ¿Hace falta desactivar el fob anterior cuando se reporta una pérdida? ¿Quién lo hace?

## B.5 Reservas de espacios comunes

**Hoy la demo hace:**
- Espacios: Rooftop Terrace, Resident Lounge, Game Room y Fitness Center. Solo el **Resident Lounge es de pago**.
- Precio del Lounge: $250/hora, mínimo 3 horas, limpieza $150, hasta 30 invitados y tiempo extra de $62.50 cada 15 minutos.
- Al reservar se **retiene** el total en la tarjeta. El staff tiene **5 días** para aprobar: al aprobar se cobra, y si rechaza o no responde a tiempo se libera.
- Cancelación gratis hasta **10 días antes**; después se retienen **$200**.
- Horarios de inicio fijos (9, 11, 13, 16, 18, 20 h), duraciones de 3, 4 o 5 horas y rangos de invitados (1-10, 11-20, 21-30).
- No se pueden aprobar dos reservas que se solapen en el mismo espacio.

28. **[Alta]** ¿Qué espacios hay en cada edificio y cuáles se pueden reservar? ¿Cuáles son de pago?
29. **[Alta]** Para cada espacio de pago: ¿precio por hora, mínimo de horas, limpieza, invitados máximos y tiempo extra?
30. **[Alta]** ¿Prefieren **retener y cobrar al aprobar** (como hoy) o **cobrar al reservar**? ¿Y los espacios gratis: también necesitan aprobación?
31. **[Alta]** ¿Cuántos días tiene el staff para aprobar? Ojo: Stripe solo mantiene una retención unos 7 días, así que eventos con mucha antelación pueden necesitar otro esquema.
32. **[Alta]** ¿Política de cancelación real? (días para cancelar gratis, cuánto se cobra después, si depende del espacio).
33. **[Alta]** ¿Se cobra un **depósito por daños**? ¿Cómo se cobran daños o tiempo extra después del evento?
34. **[Media]** ¿Qué horarios y duraciones se pueden elegir? ¿Necesitan horarios libres en vez de bloques fijos?
35. **[Media]** ¿Hay límite de reservas por residente (por mes, a la vez) o fechas especiales (festivos) con otras reglas?
36. **[Media]** ¿Qué revisa el staff antes y después de un evento (checklist)? ¿Quién entrega y recibe el espacio?
37. **[Media]** ¿El acuerdo de uso del Lounge está aprobado por legal? ¿Cambia por espacio o edificio?
38. **[Media]** Si el staff bloquea una fecha (mantenimiento) y ya hay reservas aprobadas, ¿qué se hace con ellas: cancelar y reembolsar automáticamente o avisar?
39. **[Baja]** ¿El gimnasio debe estar en "reservas" o solo como información (horario 24 h)?

## B.6 Pagos con tarjeta (Stripe)

**Hoy la demo hace:** Stripe Checkout en modo prueba. El residente paga en una página de Stripe. Los reembolsos los hace el staff desde el panel con motivo obligatorio. Las disputas se marcan para revisión.

40. **[Alta]** ¿Tienen cuenta de Stripe? ¿Una para toda la empresa o una por edificio o entidad legal?
41. **[Alta]** ¿Qué nombre debe ver el residente al pagar: "The Jay Group" o el nombre del edificio?
42. **[Alta]** ¿Cómo concilia contabilidad estos pagos? ¿Necesitan exportaciones, referencias específicas o integración con su sistema contable?
43. **[Media]** ¿Quién atiende disputas (contracargos) y quién recibe la alerta?
44. **[Media]** ¿La comisión de Stripe la absorbe la empresa o se traslada al residente?
45. **[Media]** ¿Aceptan solo tarjeta o también ACH, Apple Pay o Google Pay?
46. **[Baja]** ¿Quieren que Stripe envíe recibos por correo automáticamente, además del recibo en el portal?

## B.7 Renta

**Hoy la demo hace:** muestra un **libro de renta de ejemplo** (no cobra). Cargo mensual, gracia de 5 días, recargo de $50 si no se paga a tiempo. El staff puede registrar pagos y condonar recargos con motivo. Autopay se muestra como "pagado el día 1".

47. **[Alta]** ¿El portal debe **cobrar** la renta o solo **mostrarla** y enlazar a ManageGo?
48. **[Alta]** ¿Cuál es la política real de recargo por atraso (días de gracia e importe)? En Nueva York el máximo legal es $50 o el 5 % de la renta mensual, lo que sea menor. **Revisión legal.**
49. **[Alta]** Si solo se muestra, ¿de dónde salen cargos, pagos y saldo, y con qué frecuencia se actualizan?
50. **[Media]** ¿El staff debe poder registrar pagos o condonar recargos desde el panel, o eso se hace solo en ManageGo?
51. **[Media]** ¿Qué historial debe ver el residente (meses, recibos, método de pago enmascarado)?
52. **[Baja]** ¿Quieren recordatorios automáticos de renta? ¿Cuándo y por qué canal?

## B.8 Renovación de contrato

**Hoy la demo hace:**
- **Oferta:** el staff la crea unos **120 días** antes del vencimiento, con opciones de plazo (por ejemplo 12 y 24 meses). El panel sugiere subidas de +3 % y +5 %, pero el importe lo decide el staff.
- **Respuesta:** el residente acepta un plazo o rechaza la oferta indicando un motivo.
- **Firma, de tres formas:**
  - firma electrónica: el staff anota que la envió y quién firmó;
  - visita: el residente pide una cita y el staff la confirma o propone otra;
  - subir PDF: el residente sube el contrato firmado y el staff lo aprueba o pide cambios.
- **Cierre:** el staff contrafirma, la fecha de fin del contrato se actualiza y el contrato firmado aparece en Documentos.

53. **[Alta]** ¿Con cuánta antelación envían la oferta y cuánto tiempo tiene el residente para responder y para firmar?
54. **[Alta]** ¿Cómo se decide la renta de renovación? ¿Hay unidades de **renta estabilizada** u otros regímenes con reglas propias (subidas fijadas por la RGB, formularios obligatorios)? **Revisión legal.**
55. **[Alta]** ¿Qué plazos ofrecen (12, 18, 24 meses) y quién aprueba cada oferta antes de enviarla?
56. **[Alta]** ¿Qué métodos de firma usan de verdad? Si es firma electrónica, ¿con qué proveedor (Dropbox Sign, DocuSign) y quién la envía?
57. **[Alta]** ¿Deben firmar **todos** los residentes del contrato o basta con el titular?
58. **[Media]** Para firmar en persona: ¿horarios, días, lugar, idiomas disponibles y quién atiende?
59. **[Media]** Al subir el contrato firmado: ¿qué revisa el staff (todas las páginas, iniciales, fechas)? ¿Qué motivos de rechazo son habituales?
60. **[Media]** ¿Qué pasa si el residente no responde a tiempo o rechaza la oferta? ¿Se inicia el proceso de salida? ¿Se puede negociar?
61. **[Media]** ¿Hay documentos que el residente debe enviar antes de renovar (ingresos, seguro)? **Revisión legal** de qué se puede pedir.
62. **[Baja]** ¿Las preguntas del residente sobre la oferta las responde siempre el manager del edificio o otra persona?

## B.9 Documentos

**Hoy la demo hace:** documentos de edificio (reglamento, guías) y documentos privados por contrato (contrato renovado, otros). Solo PDF de hasta 10 MB. Se cuentan las descargas.

63. **[Alta]** ¿Qué documentos debe ver cada residente (contrato original, anexos, reglamento, guía de mudanza, seguros, avisos legales)?
64. **[Media]** ¿Quién sube los documentos y quién aprueba que sean visibles?
65. **[Media]** ¿Algún documento debe "aceptarse" o confirmarse como leído (no solo descargarse)?
66. **[Media]** ¿Cuánto tiempo deben conservarse los documentos y archivos subidos? **Revisión legal** de retención.
67. **[Baja]** ¿Necesitan otros formatos además de PDF (Word, imágenes)?

## B.10 Anuncios

**Hoy la demo hace:** el staff crea anuncios por edificio y rango de pisos, puede programarlos y darles fecha de caducidad, y marcar uno como destacado. El correo es opcional y hoy no se envía.

68. **[Media]** ¿Quién redacta y quién aprueba los anuncios antes de publicarlos?
69. **[Media]** ¿Qué tipos de anuncio son habituales (cortes de servicios, obras, eventos, pagos)? ¿Alguno urgente necesita SMS o llamada?
70. **[Media]** ¿Los anuncios importantes deben enviarse por correo además de verse en el portal?
71. **[Baja]** ¿Es útil segmentar por piso? ¿Necesitan otra segmentación (por línea de apartamentos, por residentes con mascota, etc.)?
72. **[Baja]** ¿Límites de texto: título de 80 y texto de 280 caracteres les parecen bien?

## B.11 Feedback

**Hoy la demo hace:** calificación de 1 a 5, un tema de una lista (Amenities, Maintenance, Building team, Noise, Packages and mail, Other) y un mensaje. Puede ser anónimo. El anónimo no se puede responder y el front desk no lo ve.

73. **[Media]** ¿Quién lee y responde el feedback? ¿Hay un plazo de respuesta?
74. **[Media]** ¿Quieren mantener el feedback anónimo? ¿Quién puede verlo?
75. **[Media]** ¿El feedback de mantenimiento debe convertirse en un ticket (por ejemplo, en ManageGo)? ¿O el portal debe enlazar a su sistema de mantenimiento?
76. **[Baja]** ¿Los temas de la lista son los correctos?

## B.12 Correos y comunicaciones

**Hoy la demo hace:** genera los correos (aprobación o rechazo de reservas, llaves listas, oferta de renovación, firma electrónica, recordatorio de renta) y los guarda en el outbox **sin enviarlos**. Hay seis plantillas editables.

77. **[Alta]** ¿Desde qué dirección y dominio deben salir los correos? ¿Tienen proveedor (SendGrid, Microsoft 365, Mailgun)?
78. **[Media]** ¿Qué correos quieren que reciba el residente y cuáles el staff? ¿Falta alguno?
79. **[Media]** ¿Quién redacta y aprueba los textos? ¿Llevan firma o pie legal?
80. **[Baja]** ¿Quieren SMS para algo (llaves listas, recordatorio del evento)?

## B.13 Panel de staff: operación diaria

81. **[Media]** ¿Qué tareas hace el staff cada día con el portal? ¿El Overview muestra lo que necesitan ver primero?
82. **[Media]** ¿Qué informes o exportaciones necesitan (ingresos por reservas, llaves por edificio, renovaciones por mes, ocupación)?
83. **[Media]** ¿Necesitan dar de alta residentes a mano o importarlos por CSV, o todo vendrá de ManageGo?
84. **[Baja]** ¿El calendario de reservas debe sincronizarse con Outlook o Google Calendar?

## B.14 Seguridad, privacidad y legal

85. **[Alta]** ¿Quién revisa los textos legales: acuerdo de uso de espacios, política de cancelación, consentimiento de firma electrónica, términos del portal y privacidad?
86. **[Alta]** ¿Cuánto tiempo deben conservarse pagos, auditoría, correos, feedback y archivos? ¿Qué se borra cuando un residente se va?
87. **[Media]** ¿Tienen requisitos de seguridad de la empresa (doble factor para staff, auditorías externas, ubicación de los datos)?
88. **[Media]** ¿El residente debe poder descargar o pedir el borrado de sus datos?

## B.15 Lanzamiento y soporte

89. **[Alta]** ¿En qué dominio vivirá el portal (por ejemplo `residents.jaygroupny.com`)? ¿Quién gestiona el DNS?
90. **[Alta]** ¿Quién es el contacto de la empresa para decisiones y pruebas? ¿Quién aprueba el paso a producción?
91. **[Media]** ¿Hacemos un piloto con un edificio y un grupo pequeño de residentes antes del lanzamiento completo?
92. **[Media]** ¿Quién da soporte a los residentes cuando algo falla (front desk, manager, nosotros)?
93. **[Media]** ¿Necesitan capacitación o un manual para el staff?
94. **[Baja]** ¿Quieren mantener un entorno de demo separado para enseñar y entrenar?

---

# Parte C. Valores de la demo para confirmar

Todos estos valores los inventamos para la demo. Hay que confirmarlos o corregirlos, por edificio si hace falta. Los de la tabla se cambian desde el panel (Configuración o Espacios y precios) sin tocar código.

| Valor | Hoy en la demo | Dónde se usa | Valor real |
|---|---|---|---|
| Días para aprobar una reserva | 5 | Reservas, retención de tarjeta | ______ |
| Recargo por atraso de renta | $50 | Libro de renta | ______ |
| Días de gracia de la renta | 5 | Libro de renta | ______ |
| Plazo para preparar llaves | 2 días hábiles | Llaves | ______ |
| Precio por llave | $25 (igual para todos los tipos) | Llaves | ______ |
| Máximo de llaves por pedido | 4 | Llaves | ______ |
| Antelación de la oferta de renovación | 120 días | Renovaciones | ______ |
| Subidas sugeridas de renovación | +3 % y +5 % | Renovaciones | ______ |
| Lounge: precio por hora | $250 | Reservas | ______ |
| Lounge: mínimo de horas | 3 | Reservas | ______ |
| Lounge: limpieza | $150 | Reservas | ______ |
| Lounge: invitados máximos | 30 | Reservas | ______ |
| Lounge: tiempo extra | $62.50 cada 15 min | Reservas | ______ |
| Lounge: cancelación gratis hasta | 10 días antes | Reservas | ______ |
| Lounge: retención por cancelación tardía | $200 | Reservas | ______ |
| Horas de inicio de reserva | 9, 11, 13, 16, 18, 20 h | Portal | ______ |
| Duraciones de reserva | 3, 4 o 5 horas | Portal | ______ |
| Rangos de invitados | 1-10, 11-20, 21-30 | Portal | ______ |
| Espacios gratis | Rooftop Terrace, Game Room, Fitness Center | Reservas | ______ |
| Tamaño máximo de archivo | 10 MB | Documentos y renovaciones | ______ |
| Límite de pagos | 5 intentos cada 10 minutos por residente | Pagos | ______ |
| Nombre en la página de pago | "The Jay Group" | Stripe Checkout | ______ |
| Temas de feedback | Amenities, Maintenance, Building team, Noise, Packages and mail, Other | Feedback | ______ |
| Tipos de llave | Apartment key, Mailbox key, Building fob | Llaves | ______ |

---

## Qué haremos con las respuestas

- Los **valores** de la Parte C se cambian en el panel, o en los datos de carga inicial si deben venir así desde el principio.
- Las respuestas que **cambian un proceso** (cobrar al reservar, quién firma, cobrar renta, otros roles) se convierten en tareas de desarrollo con su estimación.
- Las preguntas marcadas como **revisión legal** se pasan al abogado de la empresa antes del lanzamiento.
