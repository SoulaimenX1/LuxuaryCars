import { describe, expect, it } from 'vitest';
import {
  createLuxuryPdf,
  createLuxuryInvoicePdf,
  createLuxuryContractPdf,
  createLuxuryReceiptPdf,
} from './luxury-pdf.js';
import * as zlib from 'node:zlib';

/**
 * Helper to construct a minimal valid 2x2 RGBA PNG buffer for testing image decoding.
 */
function createMinimalPng(): Buffer {
  const width = 2;
  const height = 2;
  // Raw uncompressed scanlines: filter byte (0) + RGBA pixels
  const rawData = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowOffset = y * (1 + width * 4);
    rawData[rowOffset] = 0; // Filter: None
    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      rawData[pxOffset] = 200; // R
      rawData[pxOffset + 1] = 160; // G
      rawData[pxOffset + 2] = 100; // B
      rawData[pxOffset + 3] = 255; // A
    }
  }
  const idat = zlib.deflateSync(rawData);

  // Build PNG signature + IHDR + IDAT + IEND
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdrChunk = Buffer.alloc(25);
  ihdrChunk.writeUInt32BE(13, 0); // length
  ihdrChunk.write('IHDR', 4, 'ascii');
  ihdrChunk.writeUInt32BE(width, 8);
  ihdrChunk.writeUInt32BE(height, 12);
  ihdrChunk[16] = 8; // bit depth
  ihdrChunk[17] = 6; // color type: RGBA
  ihdrChunk[18] = 0; // compression
  ihdrChunk[19] = 0; // filter
  ihdrChunk[20] = 0; // interlace
  ihdrChunk.writeUInt32BE(0x12345678, 21); // dummy CRC

  const idatChunk = Buffer.alloc(12 + idat.length);
  idatChunk.writeUInt32BE(idat.length, 0);
  idatChunk.write('IDAT', 4, 'ascii');
  idat.copy(idatChunk, 8);
  idatChunk.writeUInt32BE(0x87654321, 8 + idat.length); // dummy CRC

  const iendChunk = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

describe('LUXUAR Luxury PDF Generator', () => {
  describe('Official Rental Contract (Strictly 2 Pages A4)', () => {
    it('generates a 2-page agreement with embedded vehicle image and LUXUAR branding', () => {
      const pngBuffer = createMinimalPng();
      const pdf = createLuxuryPdf(
        'OFFICIAL RENTAL AGREEMENT',
        'Official Custody & High-Performance Vehicle Hire Agreement',
        ['Protocol 1: Handover check', 'Protocol 2: Insurance coverage'],
        {
          contractNumber: 'CTR-2026-TEST01',
          reservationNumber: 'RES-2026-TEST01',
          customerName: 'Alexander Vance',
          customerEmail: 'alex.vance@example.com',
          vehicleName: 'Rolls-Royce Ghost Black Badge',
          licensePlate: 'RR-777-BB',
          pickupLocation: 'Budapest Flagship Showroom',
          dropoffLocation: 'Budapest Flagship Showroom',
          imageBuffer: pngBuffer,
          pickupAt: '2026-11-10T10:00:00Z',
          returnAt: '2026-11-13T10:00:00Z',
          dailyPrice: '3200.00',
          totalAmount: '9600.00',
          depositAmount: '12000.00',
          rentalDays: 3,
          paymentStatus: 'Active & In Custody',
        },
      );

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toMatch(/^%PDF-1\.4/);
      expect(pdfString).toContain('/Kids [3 0 R 4 0 R] /Count 2');
      expect(pdfString).toContain('(L U X U A R)');
      expect(pdfString).toContain('(OFFICIAL RENTAL AGREEMENT)');
      expect(pdfString).toContain('(CTR-2026-TEST01)');
      expect(pdfString).toContain('(RES-2026-TEST01)');
      expect(pdfString).toContain('(ROLLS-ROYCE GHOST BLACK BADGE)');
      expect(pdfString).toContain('(Alexander Vance)');
      expect(pdfString).toContain('EUR 9,600.00');
      expect(pdfString).toContain('EUR 12,000.00');
      expect(pdfString).toContain('/XObject << /Im1 9 0 R >>');
      expect(pdfString).toContain('(Page 1 of 2)');
      expect(pdfString).toContain('(Page 2 of 2)');
      expect(pdfString).toContain('(TERMS OF CUSTODY, VEHICLE CARE & SIGNATURES)');
      expect(pdfString).toContain('1. VEHICLE CUSTODY');
      expect(pdfString).toContain('2. OPERATING RESTRICTIONS');
      expect(pdfString).toContain('3. INSURANCE & LIABILITY');
      expect(pdfString).toContain('4. SECURITY DEPOSIT');
      expect(pdfString).toContain('5. FUEL & BATTERY');
      expect(pdfString).toContain('6. TRAFFIC FINES');
      expect(pdfString).toContain('(SHOWROOM)');
      expect(pdfString).toContain('(VALIDATION)');
      expect(pdfString).toContain('trailer');
      expect(pdfString).toContain('%%EOF');
    });

    it('renders a valid 2-page agreement gracefully when no vehicle image is provided', () => {
      const pdf = createLuxuryPdf(
        'OFFICIAL RENTAL AGREEMENT',
        'Demonstration Contract',
        ['Stipulation line without photo'],
        {
          contractNumber: 'CTR-NO-IMG',
          reservationNumber: 'RES-NO-IMG',
          customerName: 'Elena Rostova',
          vehicleName: 'Ferrari 296 GTB',
          dailyPrice: '2800.00',
          totalAmount: '5600.00',
          depositAmount: '8000.00',
          rentalDays: 2,
        },
      );

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toMatch(/^%PDF-1\.4/);
      expect(pdfString).toContain('/Count 2');
      expect(pdfString).toContain('(FERRARI 296 GTB)');
      expect(pdfString).toContain('(Elena Rostova)');
      expect(pdfString).not.toContain('/Im1');
      expect(pdfString).toContain('(Page 1 of 2)');
      expect(pdfString).toContain('(Page 2 of 2)');
      expect(pdfString).toContain('%%EOF');
    });

    it('creates contract via createLuxuryContractPdf helper', () => {
      const pdf = createLuxuryContractPdf({
        contractNumber: 'CTR-HELPER-01',
        customerName: 'Maximilian Sterling',
        vehicleName: 'Aston Martin DBS',
        totalAmount: '4500.00',
        depositAmount: '7000.00',
      });
      const pdfString = pdf.toString('latin1');
      expect(pdfString).toContain('/Count 2');
      expect(pdfString).toContain('(CTR-HELPER-01)');
      expect(pdfString).toContain('(Maximilian Sterling)');
    });
  });

  describe('Commercial Rental Invoice (Strictly ONE Page A4)', () => {
    it('generates a strict 1-page commercial rental invoice with dedicated security deposit box', () => {
      const pngBuffer = createMinimalPng();
      const pdf = createLuxuryInvoicePdf({
        invoiceNumber: 'INV-2026-0089',
        contractNumber: 'CTR-2026-0089',
        reservationNumber: 'RES-2026-0089',
        customerName: 'Marcus Aurelius',
        customerEmail: 'm.aurelius@atelier.hu',
        customerPhone: '+36 30 123 4567',
        customerAddress: 'Andrássy út 12, 1061 Budapest, Hungary',
        vehicleName: 'Porsche 911 GT3 RS',
        brandName: 'Porsche',
        modelName: '911 GT3 RS',
        licensePlate: 'P-911-GT',
        vin: 'WP0AF2A99PS123456',
        vehicleCategory: 'Track-Bred Supercar',
        pickupLocation: 'Budapest Flagship Showroom',
        dropoffLocation: 'Budapest Flagship Showroom',
        imageBuffer: pngBuffer,
        pickupAt: '2026-11-10T10:00:00Z',
        returnAt: '2026-11-13T10:00:00Z',
        dailyPrice: '1450.00',
        rentalDays: 3,
        subtotalAmount: '3425.20',
        taxRate: '27.00',
        taxAmount: '924.80',
        totalAmount: '4350.00',
        amountPaid: '4350.00',
        balanceDue: '0.00',
        depositAmount: '6000.00',
        paymentStatus: 'PAID & RECONCILED',
        paymentMethod: 'Card Online (Stripe)',
        paymentReference: 'pi_3Qy987654321',
      });

      const pdfString = pdf.toString('latin1');
      // Must be strictly 1 page
      expect(pdfString).toMatch(/^%PDF-1\.4/);
      expect(pdfString).toContain('/Count 1');
      expect(pdfString).not.toContain('/Count 2');
      expect(pdfString).toContain('(Page 1 of 1)');
      expect(pdfString).not.toContain('(Page 1 of 2)');

      // Branding & Crest
      expect(pdfString).toContain('(L U X U A R)');
      expect(pdfString).toContain('(COMMERCIAL RENTAL INVOICE)');

      // Invoice Reference & Client Details
      expect(pdfString).toContain('(INV-2026-0089)');
      expect(pdfString).toContain('(Marcus Aurelius)');
      expect(pdfString).toContain('(PORSCHE 911 GT3 RS)');
      expect(pdfString).toContain('PLATE: P-911-GT');

      // Itemized Financial Rows
      expect(pdfString).toContain('EUR 3,425.20');
      expect(pdfString).toContain('27.00%');
      expect(pdfString).toContain('EUR 924.80');
      expect(pdfString).toContain('EUR 4,350.00');
      expect(pdfString).toContain('EUR 0.00');

      // Dedicated Separate Security Deposit Box
      expect(pdfString).toContain('SECURITY DEPOSIT GUARANTEE');
      expect(pdfString).toContain('(NOT RENTAL REVENUE)');
      expect(pdfString).toContain('EUR 6,000.00');
      expect(pdfString).toContain('NOT rental income');

      // Embedded Image
      expect(pdfString).toContain('/XObject << /Im1');
      expect(pdfString).toContain('%%EOF');
    });

    it('renders single-page invoice with promotional discounts and delivery charges', () => {
      const pdf = createLuxuryPdf(
        'COMMERCIAL RENTAL INVOICE',
        'Official Commercial Rental Invoice',
        [],
        {
          invoiceNumber: 'INV-DISC-01',
          reservationNumber: 'RES-DISC-01',
          customerName: 'Victoria Secret',
          vehicleName: 'Lamborghini Revuelto',
          dailyPrice: '3500.00',
          rentalDays: 2,
          deliveryFee: '150.00',
          discountAmount: '500.00',
          promotionCode: 'VIPAUTUMN',
          extrasAmount: '200.00',
          subtotalAmount: '5000.00',
          taxRate: '27.00',
          taxAmount: '1350.00',
          totalAmount: '6350.00',
          amountPaid: '6350.00',
          balanceDue: '0.00',
          depositAmount: '10000.00',
        },
      );

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toContain('/Count 1');
      expect(pdfString).toContain('(INV-DISC-01)');
      expect(pdfString).toContain('VIPAUTUMN');
      expect(pdfString).toContain('EUR 6,350.00');
      expect(pdfString).toContain('(Page 1 of 1)');
      expect(pdfString).toContain('%%EOF');
    });
  });

  describe('Official Payment Receipt (Strictly ONE Page A4)', () => {
    it('generates a single-page receipt with treasury stamp', () => {
      const pdf = createLuxuryReceiptPdf({
        reservationNumber: 'RES-PAY-99',
        customerName: 'Sophia Laurent',
        vehicleName: 'Bentley Continental GT',
        totalAmount: '4500.00',
        depositAmount: '5000.00',
        paymentMethod: 'Stripe Gateway',
        paymentStatus: 'RENTAL PAYMENT',
      });

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toMatch(/^%PDF-1\.4/);
      expect(pdfString).toContain('/Count 1');
      expect(pdfString).toContain('(OFFICIAL PAYMENT RECEIPT)');
      expect(pdfString).toContain('(Sophia Laurent)');
      expect(pdfString).toContain('EUR 4,500.00');
      expect(pdfString).toContain('(TREASURY)');
      expect(pdfString).toContain('(RECONCILED)');
      expect(pdfString).toContain('(Page 1 of 1)');
      expect(pdfString).toContain('%%EOF');
    });

    it('embeds both authentic vehicle photo and brand logo when brandLogoBuffer is supplied', () => {
      const pngBuffer = createMinimalPng();
      const logoPng = createMinimalPng();
      const invoicePdf = createLuxuryInvoicePdf({
        invoiceNumber: 'INV-BRAND-01',
        reservationNumber: 'RES-BRAND-01',
        customerName: 'Claire Moreau',
        vehicleName: 'Ferrari 296 GTB',
        brandName: 'Ferrari',
        imageBuffer: pngBuffer,
        brandLogoBuffer: logoPng,
        totalAmount: '3200.00',
        depositAmount: '8000.00',
      }).toString('latin1');
      expect(invoicePdf).toContain('/XObject << /Im1 7 0 R /Im2 9 0 R >>');
      expect(invoicePdf).toContain('/Im1 Do');
      expect(invoicePdf).toContain('/Im2 Do');

      const receiptLogoOnly = createLuxuryReceiptPdf({
        reservationNumber: 'RES-BRAND-02',
        customerName: 'Claire Moreau',
        vehicleName: 'Ferrari 296 GTB',
        brandLogoBuffer: logoPng,
        totalAmount: '3200.00',
        depositAmount: '8000.00',
      }).toString('latin1');
      expect(receiptLogoOnly).toContain('/XObject << /Im2 7 0 R >>');
      expect(receiptLogoOnly).toContain('/Im2 Do');
    });

    it('renders a bespoke Rental Payment Receipt with itemized breakdown, discount, and separate deposit cross-reference', () => {
      const pngBuffer = createMinimalPng();
      const logoPng = createMinimalPng();
      const pdf = createLuxuryReceiptPdf({
        paymentId: '7f9c2a1b-4480-4e2f-9a81-c0129b7e4410',
        paymentType: 'rental_payment',
        provider: 'stripe',
        receiptNumber: 'REC-2026-000042-7F9C',
        contractNumber: 'CTR-2026-000042',
        reservationNumber: 'RES-2026-000042',
        customerName: 'Alexander Vance',
        customerEmail: 'alexander.vance@atelier-private.hu',
        customerPhone: '+36 30 555 0198',
        customerAddress: 'Andrassy ut 45, 1061 Budapest, Hungary',
        driverLicense: 'HU-9928410',
        vehicleName: 'Ferrari SF90 Stradale',
        vehicleCategory: 'Hypercar',
        vehicleYear: 2025,
        licensePlate: 'LC-0001',
        vin: 'ZFF95NLA000274111',
        pickupAt: '2026-11-22T10:00:00Z',
        returnAt: '2026-11-25T10:00:00Z',
        paidAt: '2026-11-22T09:14:22Z',
        rentalDays: 3,
        dailyPrice: '1500.00',
        extrasAmount: '250.00',
        deliveryFee: '150.00',
        discountAmount: '400.00',
        promotionCode: 'ATELIER10',
        rentalTotalAmount: '4500.00',
        transactionAmount: '4500.00',
        totalAmount: '4500.00',
        rentalPaidAmount: '4500.00',
        rentalBalanceDue: '0.00',
        depositAmount: '6000.00',
        depositStatus: 'held',
        depositReceivedAmount: '6000.00',
        paymentMethod: 'Credit / Debit Card (Stripe)',
        paymentReference: 'pi_3Qy987654321RES2026000042',
        imageBuffer: pngBuffer,
        brandLogoBuffer: logoPng,
      });

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toMatch(/^%PDF-1\.4/);
      expect(pdfString).toContain('/Count 1');
      expect(pdfString).toContain('(RENTAL PAYMENT RECEIPT)');
      expect(pdfString).toContain('REC-2026-000042-7F9C');
      expect(pdfString).toContain('alexander.vance@atelier-private.hu');
      expect(pdfString).toContain('ATELIER10');
      expect(pdfString).toContain('EUR 4,500.00');
      expect(pdfString).toContain('EUR 6,000.00');
      expect(pdfString).toContain('(HELD: EUR 6,000.00)');
      expect(pdfString).toContain('(SETTLED & RECONCILED)');
      expect(pdfString).toContain('/XObject << /Im1 7 0 R /Im2 9 0 R >>');
      expect(pdfString).toContain('(Page 1 of 1)');
    });

    it('renders a partial Rental Payment Receipt showing remaining balance due', () => {
      const pdf = createLuxuryReceiptPdf({
        paymentId: '11111111-2222-4333-8444-555555555555',
        paymentType: 'rental_payment',
        reservationNumber: 'RES-PARTIAL-01',
        customerName: 'Lucas Meyer',
        vehicleName: 'Porsche 911 GT3 RS',
        rentalDays: 3,
        dailyPrice: '1500.00',
        rentalTotalAmount: '4500.00',
        transactionAmount: '1500.00',
        totalAmount: '1500.00',
        rentalPaidAmount: '1500.00',
        rentalBalanceDue: '3000.00',
        depositAmount: '5000.00',
        depositStatus: 'pending',
        depositReceivedAmount: '0.00',
        paymentMethod: 'Direct Bank Wire Transfer',
        paymentReference: 'WIRE-PARTIAL-01',
      });

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toContain('(PARTIAL SETTLEMENT)');
      expect(pdfString).toContain('EUR 1,500.00');
      expect(pdfString).toContain('(Balance Due)');
      expect(pdfString).toContain('EUR 3,000.00');
      expect(pdfString).toContain('(PENDING ESCROW)');
    });

    it('renders a dedicated Security Deposit Escrow Receipt distinct from rental revenue', () => {
      const pngBuffer = createMinimalPng();
      const logoPng = createMinimalPng();
      const pdf = createLuxuryReceiptPdf({
        paymentId: '9a4e11cd-2109-4b3a-8c11-f9201a88c210',
        paymentType: 'deposit_payment',
        provider: 'stripe',
        receiptNumber: 'DEP-2026-000042-9A4E',
        reservationNumber: 'RES-2026-000042',
        customerName: 'Alexander Vance',
        customerEmail: 'alexander.vance@atelier-private.hu',
        vehicleName: 'Ferrari SF90 Stradale',
        vehicleValue: '540000.00',
        licensePlate: 'LC-0001',
        rentalDays: 3,
        rentalTotalAmount: '4500.00',
        rentalPaidAmount: '4500.00',
        transactionAmount: '6000.00',
        totalAmount: '6000.00',
        depositAmount: '6000.00',
        depositStatus: 'held',
        depositReceivedAmount: '6000.00',
        depositOutstandingAmount: '0.00',
        paymentMethod: 'Credit / Debit Card (Stripe)',
        paymentReference: 'pi_3Qy987654321RES2026000042-deposit',
        imageBuffer: pngBuffer,
        brandLogoBuffer: logoPng,
      });

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toMatch(/^%PDF-1\.4/);
      expect(pdfString).toContain('/Count 1');
      expect(pdfString).toContain('(OFFICIAL PAYMENT RECEIPT)');
      expect(pdfString).toContain('(SECURITY DEPOSIT RECEIPT)');
      expect(pdfString).toContain('(HELD IN ESCROW)');
      expect(pdfString).toContain('(NON-REVENUE GUARANTEE)');
      expect(pdfString).toContain('EUR 0.00 \\(Exempt Escrow\\)');
      expect(pdfString).toContain('EUR 6,000.00');
      expect(pdfString).toContain('EUR 540,000.00');
      expect(pdfString).toContain('(ESCROW VERIFIED)');
      expect(pdfString).toContain('(Page 1 of 1)');
    });

    it('renders a Deposit Refund Receipt accurately with net refunded amount and retention reason', () => {
      const pdf = createLuxuryReceiptPdf({
        paymentId: '3b12ff00-8833-4a91-8122-001122334455',
        paymentType: 'deposit_refund',
        provider: 'manual_agency',
        receiptNumber: 'DEP-2026-000077-3B12',
        reservationNumber: 'RES-2026-000077',
        customerName: 'Claire Moreau',
        vehicleName: 'Rolls-Royce Ghost Black Badge',
        rentalTotalAmount: '9600.00',
        rentalPaidAmount: '9600.00',
        transactionAmount: '9250.00',
        totalAmount: '9250.00',
        depositAmount: '10000.00',
        depositStatus: 'partially_retained',
        depositReceivedAmount: '10000.00',
        depositReleasedAmount: '9250.00',
        depositRetainedAmount: '750.00',
        depositRetentionReason: 'Front carbon splitter scuff refinishing',
        paymentMethod: 'Agency Counter POS Card',
      });

      const pdfString = pdf.toString('latin1');
      expect(pdfString).toContain('(DEPOSIT REFUND RECEIPT)');
      expect(pdfString).toContain('(PARTIAL REFUND SETTLED)');
      expect(pdfString).toContain('(Net Refunded to Client)');
      expect(pdfString).toContain('EUR 9,250.00');
      expect(pdfString).toContain('-EUR 750.00');
      expect(pdfString).toContain('Front carbon splitter scuff refinishing');
    });

    it('uses unified LUXUAR Car Rental logo and open white car showcase (zero black box) across all 4 PDFs', () => {
      const pngBuffer = createMinimalPng();
      const baseOpts = {
        contractNumber: 'CTR-UNI-01',
        invoiceNumber: 'INV-UNI-01',
        reservationNumber: 'RES-UNI-01',
        customerName: 'Alexander Vance',
        vehicleName: 'Ferrari SF90 Stradale',
        licensePlate: 'LC-0001',
        dailyPrice: '1500.00',
        totalAmount: '4500.00',
        depositAmount: '6000.00',
        rentalDays: 3,
        imageBuffer: pngBuffer,
      };

      const docs = [
        createLuxuryInvoicePdf(baseOpts),
        createLuxuryContractPdf(baseOpts),
        createLuxuryReceiptPdf({ ...baseOpts, paymentType: 'rental_payment' }),
        createLuxuryReceiptPdf({ ...baseOpts, paymentType: 'deposit_payment' }),
      ];

      for (const buf of docs) {
        const str = buf.toString('latin1');
        expect(str).toContain('(L U X U A R)');
        expect(str).toContain('(PREMIUM CAR RENTAL)');
        expect(str).not.toContain('0.05 0.055 0.065 rg');
        expect(str).not.toContain('BUDAPEST AUTOMOTIVE ATELIER');
        expect(str).not.toContain('P R E M I U M   A U T O M O T I V E   A T E L I E R');
      }
    });
  });
});
