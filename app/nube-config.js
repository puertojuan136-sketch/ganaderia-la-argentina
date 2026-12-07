// Configuración de la nube (Firebase) para sincronizar los equipos.
// Mientras sea null, la app funciona igual pero cada equipo guarda solo sus propios datos.
//
// Para activarla, reemplace null por el objeto que da Firebase al registrar la app web
// (Consola de Firebase → Configuración del proyecto → Tus apps → Configuración del SDK), por ejemplo:
//
// export default {
//   apiKey: '...',
//   authDomain: 'mi-proyecto.firebaseapp.com',
//   projectId: 'mi-proyecto',
//   storageBucket: 'mi-proyecto.firebasestorage.app',
//   messagingSenderId: '...',
//   appId: '...',
// };
//
// Estos datos no son secretos: lo que protege la información son las reglas de seguridad
// (archivo firestore.rules), que solo dejan entrar a los correos autorizados.
export default {
  apiKey: 'AIzaSyAG6y6zsgyN_R3G_Hc7gmZxwPhe4saS2TI',
  authDomain: 'ganaderia-la-argentina.firebaseapp.com',
  projectId: 'ganaderia-la-argentina',
  storageBucket: 'ganaderia-la-argentina.firebasestorage.app',
  messagingSenderId: '682258082313',
  appId: '1:682258082313:web:9adbe28c59c84f120fa6d8',
  ganaderia: 'la-argentina',
};
