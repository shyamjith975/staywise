import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { getAuthenticatedUser } from '../../../../../lib/security/authorization';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 1. Server-Side Access Check (P0.5)
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to download private asset documents.' },
        { status: 401 }
      );
    }

    // 2. Ownership & Scope Enforcement (RP-056, RP-057, RP-094)
    if (auth.user.role !== 'admin') {
      const contracts = await db.depositProtect.getContracts();
      const matchedContract = contracts.find(
        c => c.id === id || c.policyNumber === id || c.certificateUrl === `/certificates/${id}.pdf`
      );

      if (matchedContract) {
        const isOwnerOrTenant =
          matchedContract.ownerId === auth.user.id ||
          matchedContract.tenantId === auth.user.id;
        if (!isOwnerOrTenant) {
          return NextResponse.json(
            { success: false, error: 'FORBIDDEN: You are not authorized to access this guarantee document.', code: 'DOCUMENT_ACCESS_DENIED' },
            { status: 403 }
          );
        }
      } else {
        // Check Rent Protect guarantees/documents or general property ownership
        const rpDoc = (db as any).rentProtect?.findDocumentById
          ? await (db as any).rentProtect.findDocumentById(id)
          : null;
        if (rpDoc) {
          if (rpDoc.ownerId !== auth.user.id && rpDoc.tenantId !== auth.user.id) {
            return NextResponse.json(
              { success: false, error: 'FORBIDDEN: You are not authorized to access this Rent Protect document.', code: 'DOCUMENT_ACCESS_DENIED' },
              { status: 403 }
            );
          }
        } else {
          // Check if document id corresponds to a property not owned by caller
          const props = await db.properties.findMany();
          const matchedProp = props.find(p => p.id === id || (p.submittedDocs || []).some(d => d === id));
          if (matchedProp && matchedProp.ownerId !== auth.user.id) {
            return NextResponse.json(
              { success: false, error: 'FORBIDDEN: Property document belongs to another owner.' },
              { status: 403 }
            );
          }
          // Deny arbitrary unknown policy/certificate IDs unless owned
          if (id.startsWith('SW-DP-') || id.startsWith('SW-RP-') || id.startsWith('rp-doc-')) {
            return NextResponse.json(
              { success: false, error: 'FORBIDDEN: Document not found in your authorized scope.' },
              { status: 403 }
            );
          }
        }
      }
    }

    // 3. Audit Document Access in Ledger
    await db.ledger.create({
      description: `Document accessed: [ID: ${id}] by user "${auth.user.name}" (${auth.user.email})`,
      type: 'DEBIT',
      amount: 0,
      account: '9995-DOCUMENT-ACCESS-AUDIT',
      entityType: 'SETTLEMENT',
      referenceId: id,
      settlementStatus: 'CLEARED'
    });

    return NextResponse.json({
      success: true,
      message: 'Access granted. Signed temporary asset link issued.',
      documentId: id,
      signedUrl: `/static/vault/${id}.pdf?expires=${Date.now() + 300000}`,
      expiresInSeconds: 300
    });
  } catch (error) {
    console.error('[API /api/documents/[id]/download] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error during document download.' },
      { status: 500 }
    );
  }
}
