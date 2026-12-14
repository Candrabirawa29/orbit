/**
 * Eksperimen LM-10/LM-11 (Feature-Flag Gated: `exp_knowledge_links`):
 * Peta tautan konsep ringan berbasis relasi eksplisit DocumentLink & DocumentTermLink.
 */

export interface KnowledgeMapNode {
  id: string;
  title: string;
  outgoingDocCount: number;
  incomingDocCount: number;
  linkedTermCount: number;
  totalConnections: number;
}

export interface LightweightKnowledgeMapSummary {
  totalDocuments: number;
  totalDocLinks: number;
  totalTermLinks: number;
  orphanDocuments: { id: string; title: string }[];
  topHubNodes: KnowledgeMapNode[];
}

export function buildLightweightKnowledgeMap(input: {
  documents: { id: string; title: string }[];
  docLinks: { sourceDocId: string; targetDocId: string }[];
  termLinks: { documentId: string; termId: string }[];
}): LightweightKnowledgeMapSummary {
  const validDocIds = new Set(input.documents.map((d) => d.id));
  const outgoing = new Map<string, number>();
  const incoming = new Map<string, number>();
  const termsByDoc = new Map<string, number>();

  let validDocLinkCount = 0;
  for (const link of input.docLinks) {
    if (!validDocIds.has(link.sourceDocId) || !validDocIds.has(link.targetDocId)) continue;
    if (link.sourceDocId === link.targetDocId) continue;
    validDocLinkCount += 1;
    outgoing.set(link.sourceDocId, (outgoing.get(link.sourceDocId) ?? 0) + 1);
    incoming.set(link.targetDocId, (incoming.get(link.targetDocId) ?? 0) + 1);
  }

  let validTermLinkCount = 0;
  for (const tl of input.termLinks) {
    if (!validDocIds.has(tl.documentId)) continue;
    validTermLinkCount += 1;
    termsByDoc.set(tl.documentId, (termsByDoc.get(tl.documentId) ?? 0) + 1);
  }

  const nodes: KnowledgeMapNode[] = input.documents.map((doc) => {
    const outC = outgoing.get(doc.id) ?? 0;
    const inC = incoming.get(doc.id) ?? 0;
    const termC = termsByDoc.get(doc.id) ?? 0;
    return {
      id: doc.id,
      title: doc.title,
      outgoingDocCount: outC,
      incomingDocCount: inC,
      linkedTermCount: termC,
      totalConnections: outC + inC + termC,
    };
  });

  const orphanDocuments = nodes
    .filter((n) => n.totalConnections === 0)
    .map((n) => ({ id: n.id, title: n.title }))
    .slice(0, 8);

  const topHubNodes = [...nodes]
    .filter((n) => n.totalConnections > 0)
    .sort((a, b) => b.totalConnections - a.totalConnections || a.title.localeCompare(b.title))
    .slice(0, 6);

  return {
    totalDocuments: input.documents.length,
    totalDocLinks: validDocLinkCount,
    totalTermLinks: validTermLinkCount,
    orphanDocuments,
    topHubNodes,
  };
}
