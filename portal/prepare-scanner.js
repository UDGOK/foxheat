const fs=require('node:fs'),path=require('node:path');
let dir=path.dirname(require.resolve('@zxing/browser'));
while(!fs.existsSync(path.join(dir,'umd','zxing-browser.min.js'))){
 const parent=path.dirname(dir);if(parent===dir)throw Error('Could not locate ZXing browser bundle');dir=parent;
}
fs.copyFileSync(path.join(dir,'umd','zxing-browser.min.js'),path.join(__dirname,'public','fox-barcode.js'));

fs.copyFileSync(require.resolve('qrcode-generator'),path.join(__dirname,'public','fox-qr.js'));

fs.copyFileSync(require.resolve('pdf-lib/dist/pdf-lib.min.js'),path.join(__dirname,'public','fox-pdf.js'));
