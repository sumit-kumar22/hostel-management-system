import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, ShieldCheck } from 'lucide-react';
import vasatiqLogo from '../assets/vasatiq-logo.png';
import { StatusBadge } from './StatusBadge';

export function HostelIdCardView({ card, showActions = true }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [side, setSide] = useState('both'); // 'front' | 'back' | 'both'

  useEffect(() => {
    if (!card?.qrToken) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(card.qrToken, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [card?.qrToken]);

  if (!card) return null;

  const initials = String(card.studentName || 'ST')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleDownloadPdf = async () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [86, 54] });

    // Front side (CR80 ID card proportions 86mm x 54mm)
    doc.setFillColor(20, 36, 102);
    doc.rect(0, 0, 86, 13, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.text('VASATIQ HOSTEL MANAGEMENT', 4, 6);
    doc.setFontSize(6.5);
    doc.text(card.hostelName || 'Vidya Bhavan School Hostel', 4, 10);

    // Card fields
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.text(String(card.studentName || ''), 24, 20);
    doc.setFontSize(6.5);
    doc.text(`Hostel ID: ${card.hostelUniqueId}`, 24, 24.5);
    doc.text(`Adm No: ${card.admissionNo}`, 24, 28.5);
    doc.text(`Class: ${card.classCourse}`, 24, 32.5);
    doc.text(`Room: ${card.roomCode} / Bed: ${card.bedCode}`, 24, 36.5);
    doc.text(`${card.buildingName} · Floor ${card.floorNumber}`, 24, 40.5);
    doc.text(`AY: ${card.academicYear} | Status: ${card.status}`, 24, 44.5);
    doc.text(`Issued: ${card.issueDate} | Exp: ${card.expiryDate}`, 24, 48.5);

    // Photo box placeholder / monogram
    doc.setDrawColor(203, 213, 225);
    doc.rect(4, 16, 17, 21);
    doc.setFontSize(11);
    doc.text(initials, 9.5, 28);

    // QR on front-right if active
    if (qrDataUrl && card.status === 'Active') {
      doc.addImage(qrDataUrl, 'PNG', 65, 16, 17, 17);
    }

    // Back side
    doc.addPage([86, 54], 'landscape');
    doc.setFillColor(0, 168, 150);
    doc.rect(0, 0, 86, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text('SMART GATE VERIFICATION & EMERGENCY INFO', 4, 6.5);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(6.5);
    doc.text(`Card Serial: ${card.cardNumber}`, 5, 17);
    doc.text('1. Carry this card for all hostel gate entries and exits.', 5, 22);
    doc.text('2. Lost card? Report immediately to Hostel Admin to revoke QR.', 5, 26);
    doc.text('3. Emergency: Police/Ambulance 112 | Childline 1098', 5, 30);
    doc.text('4. Warden Desk: +91 98201 11003', 5, 34);
    doc.text(`Valid Until: ${card.expiryDate}`, 5, 42);

    if (qrDataUrl && card.status === 'Active') {
      doc.addImage(qrDataUrl, 'PNG', 57, 14, 24, 24);
    }

    doc.save(`${card.hostelUniqueId || 'hostel-id-card'}.pdf`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {showActions && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className={`btn btn-sm ${side === 'both' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSide('both')}>
              Front & Back
            </button>
            <button type="button" className={`btn btn-sm ${side === 'front' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSide('front')}>
              Front
            </button>
            <button type="button" className={`btn btn-sm ${side === 'back' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSide('back')}>
              Back
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
              <Printer size={14} aria-hidden="true" /> Print ID Card
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadPdf}>
              <Download size={14} aria-hidden="true" /> Download PDF
            </button>
          </div>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: side === 'both' ? 'repeat(auto-fit, minmax(320px, 1fr))' : 'minmax(320px, 440px)',
          gap: 18,
        }}
      >
        {(side === 'both' || side === 'front') && (
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              border: '1px solid var(--border-medium)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {/* Front Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #142466 0%, #0f172a 100%)',
                color: '#fff',
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={vasatiqLogo}
                  alt="Vasatiq"
                  style={{ height: 34, background: '#fff', borderRadius: 6, padding: 2 }}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>VASATIQ HOSTEL ID</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>{card.hostelName}</div>
                </div>
              </div>
              <StatusBadge status={card.status} />
            </div>

            {/* Front Body */}
            <div style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                {card.photoUrl ? (
                  <img
                    src={card.photoUrl}
                    alt={card.studentName}
                    style={{ width: 76, height: 92, objectFit: 'cover', borderRadius: 10, border: '2px solid var(--color-primary-border)' }}
                  />
                ) : (
                  <div
                    style={{
                      width: 76,
                      height: 92,
                      borderRadius: 10,
                      background: 'var(--color-primary-soft)',
                      color: 'var(--color-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: 24,
                      border: '2px solid var(--color-primary-border)',
                    }}
                  >
                    {initials}
                  </div>
                )}
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-primary)' }}>
                  {card.hostelUniqueId}
                </span>
              </div>

              <div style={{ flex: 1, minWidth: 165, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>
                  {card.studentName}
                </div>
                <div><strong>Admission No:</strong> {card.admissionNo}</div>
                <div><strong>Class / Course:</strong> {card.classCourse}</div>
                <div><strong>Building:</strong> {card.buildingName}</div>
                <div><strong>Floor:</strong> {card.floorName} ({card.floorNumber})</div>
                <div><strong>Room / Bed:</strong> {card.roomCode} · {card.bedCode}</div>
                <div><strong>Academic Year:</strong> {card.academicYear}</div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                {qrDataUrl && card.status === 'Active' ? (
                  <img
                    src={qrDataUrl}
                    alt="Hostel Gate Verification QR"
                    style={{ width: 88, height: 88, border: '1px solid var(--border-light)', borderRadius: 8, padding: 3 }}
                  />
                ) : (
                  <div
                    style={{
                      width: 88,
                      height: 88,
                      borderRadius: 8,
                      background: 'var(--bg-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      textAlign: 'center',
                      color: 'var(--color-danger)',
                      fontWeight: 600,
                      padding: 6,
                    }}
                  >
                    QR REVOKED ({card.status})
                  </div>
                )}
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{card.cardNumber}</span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-subtle)',
                borderTop: '1px solid var(--border-light)',
                padding: '8px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 11,
                color: 'var(--text-secondary)',
              }}
            >
              <span>Issued: <strong>{card.issueDate}</strong></span>
              <span>Valid Until: <strong>{card.expiryDate}</strong></span>
            </div>
          </div>
        )}

        {(side === 'both' || side === 'back') && (
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              border: '1px solid var(--border-medium)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-md)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #00a896 0%, #0f766e 100%)',
                color: '#fff',
                padding: '10px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <strong style={{ fontSize: 12 }}>SMART GATE VERIFICATION — BACK</strong>
              <ShieldCheck size={16} aria-hidden="true" />
            </div>

            <div style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'center' }}>
              <div style={{ flex: 1, fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div><strong>Card Serial:</strong> {card.cardNumber}</div>
                <div>• Present this card at the hostel gate for QR verification before physical entry or exit.</div>
                <div>• QR contains only a revocable verification ID (no personal phone, address, or password).</div>
                <div>• If lost, report immediately to Hostel Admin to revoke QR and issue a replacement.</div>
                <div><strong>Emergency:</strong> 112 (Police/Ambulance) · 1098 (Childline) · Warden: +91 98201 11003</div>
              </div>
              {qrDataUrl && card.status === 'Active' && (
                <img
                  src={qrDataUrl}
                  alt="Hostel Gate Verification QR Large"
                  style={{ width: 106, height: 106, border: '1px solid var(--border-light)', borderRadius: 8, padding: 4, flexShrink: 0 }}
                />
              )}
            </div>

            <div
              style={{
                background: 'var(--bg-subtle)',
                borderTop: '1px solid var(--border-light)',
                padding: '8px 16px',
                fontSize: 11,
                color: 'var(--text-muted)',
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span>Property of {card.hostelName}</span>
              <span>Status: {card.status}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
