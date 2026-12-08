// Ajusta o Info.plist do projeto iOS: AdMob, rastreamento (ATT), criptografia e nome.
import fs from 'node:fs';import plist from 'plist';
const f='ios/App/App/Info.plist';const p=plist.parse(fs.readFileSync(f,'utf8'));
p.CFBundleDisplayName='Safrou';
p.GADApplicationIdentifier=process.env.ADMOB_IOS_APP_ID||'ca-app-pub-3940256099942544~1458002511'; // ID de teste se não houver
p.NSLocationWhenInUseUsageDescription='O Safrou usa sua localização para marcar o local e o perímetro dos seus ensaios de campo e para a previsão do tempo do seu local. A localização fica salva só no seu aparelho.';
p.NSCameraUsageDescription='O Safrou usa a câmera para você tirar fotos das avaliações dos seus ensaios de campo. As fotos ficam salvas só no seu aparelho.';
p.NSPhotoLibraryUsageDescription='O Safrou acessa suas fotos só quando você escolhe imagens para adicionar a uma avaliação de ensaio.';
p.NSUserTrackingUsageDescription='Usamos esta permissão só para mostrar anúncios mais relevantes. O app funciona normalmente se você não permitir.';
p.ITSAppUsesNonExemptEncryption=false;
p.UIRequiresFullScreen=false;
// redes de anúncio do Google (lista mínima recomendada pelo AdMob)
p.SKAdNetworkItems=[{SKAdNetworkIdentifier:'cstr6suwn9.skadnetwork'}];
fs.writeFileSync(f,plist.build(p));console.log('Info.plist ajustado');
