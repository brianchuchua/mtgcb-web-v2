import { QRCodeSVG } from 'qrcode.react';

// A QR code for a printed sheet: black on white, drawn in the browser as an SVG so it prints
// sharp at any size and the link is never sent anywhere to be turned into a picture.
// Level M survives a smudge or a fold. The size on paper comes from the print stylesheet.
export const PrintQrCode = ({ url, caption }: PrintQrCodeProps) => (
  <div className="print-qr" data-testid="print-qr" data-url={url}>
    <QRCodeSVG value={url} level="M" marginSize={0} bgColor="#ffffff" fgColor="#000000" />
    {caption && <span className="print-qr-caption">{caption}</span>}
  </div>
);

interface PrintQrCodeProps {
  url: string;
  caption?: string;
}
