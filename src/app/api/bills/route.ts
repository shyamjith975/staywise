import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { isPgPropertyType } from '../../../lib/occupancy/calculator';

export async function GET() {
  try {
    const bills = await db.bills.findMany();
    return NextResponse.json({ success: true, count: bills.length, data: bills });
  } catch (error) {
    console.error('[API /api/bills] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch bills' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.propertyId) {
      const prop = await db.properties.findById(String(body.propertyId));
      if (prop && isPgPropertyType(prop.type)) {
        return NextResponse.json(
          {
            success: false,
            code: 'PG_ELECTRICITY_IS_EXPENSE',
            error: 'Electricity bills for PG properties are recorded as property expenses (via /api/expenses), not billed to individual bed tenants.'
          },
          { status: 400 }
        );
      }
    }
    const newBill = await db.bills.create({
      ...body,
      id: body.id || `ebill-${Date.now()}`,
      uploadedAt: new Date().toISOString()
    });
    invalidateBootstrapCache();

    return NextResponse.json({ success: true, data: newBill }, { status: 201 });
  } catch (error) {
    console.error('[API /api/bills] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to record electricity bill' }, { status: 500 });
  }
}
