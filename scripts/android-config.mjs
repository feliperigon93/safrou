// Ajusta o projeto Android gerado pelo Capacitor: ID do AdMob, nome do app e versão.
// Uso: VERSAO=1.0 BUILD=3 ADMOB_ANDROID_APP_ID=ca-app-pub-...~... node scripts/android-config.mjs
import fs from 'node:fs';
const man='android/app/src/main/AndroidManifest.xml';
const gradle='android/app/build.gradle';
const strings='android/app/src/main/res/values/strings.xml';

// 1. AdMob: meta-data obrigatório dentro de <application> (ID de teste se não houver)
const admob=process.env.ADMOB_ANDROID_APP_ID||'ca-app-pub-3940256099942544~3347511713';
let m=fs.readFileSync(man,'utf8');
if(!m.includes('com.google.android.gms.ads.APPLICATION_ID')){
  m=m.replace(/(<application[^>]*>)/,`$1\n        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${admob}"/>`);
}
// permissões usadas pelos Ensaios de campo (GPS e câmera)
for(const perm of ['android.permission.ACCESS_FINE_LOCATION','android.permission.ACCESS_COARSE_LOCATION','android.permission.CAMERA']){
  if(!m.includes(perm))m=m.replace(/(<\/manifest>)/,`    <uses-permission android:name="${perm}" />\n$1`);
}
if(!m.includes('android.hardware.camera'))m=m.replace(/(<\/manifest>)/,`    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n$1`);
fs.writeFileSync(man,m);

// 2. Nome que aparece embaixo do ícone
let s=fs.readFileSync(strings,'utf8');
s=s.replace(/(<string name="app_name">)[^<]*(<\/string>)/,'$1Safrou$2').replace(/(<string name="title_activity_main">)[^<]*(<\/string>)/,'$1Safrou$2');
fs.writeFileSync(strings,s);

// 3. Versão (nome visível) e versionCode (número que precisa sempre subir)
const versao=process.env.VERSAO||'1.0';const build=parseInt(process.env.BUILD||'1',10);
let g=fs.readFileSync(gradle,'utf8');
g=g.replace(/versionCode\s+\d+/,`versionCode ${build}`).replace(/versionName\s+"[^"]*"/,`versionName "${versao}"`);
fs.writeFileSync(gradle,g);
// 4. Android mínimo 7.0 (SDK 24), exigido pela Proteção Automática do Google Play
const vars='android/variables.gradle';
if(fs.existsSync(vars)){let v=fs.readFileSync(vars,'utf8');v=v.replace(/minSdkVersion\s*=\s*\d+/,'minSdkVersion = 24').replace(/compileSdkVersion\s*=\s*\d+/,'compileSdkVersion = 36').replace(/targetSdkVersion\s*=\s*\d+/,'targetSdkVersion = 36');fs.writeFileSync(vars,v)}
// 5. API 36 exigida pelo Google Play
const props='android/gradle.properties';
if(fs.existsSync(props)){let p=fs.readFileSync(props,'utf8');if(!p.includes('suppressUnsupportedCompileSdk'))fs.writeFileSync(props,p+'\nandroid.suppressUnsupportedCompileSdk=36\n')}
g=fs.readFileSync(gradle,'utf8');if(/minSdkVersion\s+\d+/.test(g)){g=g.replace(/minSdkVersion\s+\d+/,'minSdkVersion 24');fs.writeFileSync(gradle,g)}
console.log('Android ajustado: versão',versao,'build',build,'AdMob',admob.includes('3940256099942544')?'(teste)':'(real)');
