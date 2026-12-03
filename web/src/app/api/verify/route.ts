import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { Address, Hex, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export interface ChecklistItem {
  criterion: string;
  passed: boolean;
  note: string;
}

export interface AIVerificationResponse {
  dealId: number;
  score: number;
  completeness: number;
  technicalQuality: number;
  securityAndEdgeCases: number;
  verdictSummary: string;
  checklist: ChecklistItem[];
  reportURI: string;
  sigDeadline: number;
  signature: Hex;
  oracleAddress: Address;
  engineMode: "gemini-4-hydrogen" | "deterministic-rubric-fallback";
}

const DEFAULT_DEV_ORACLE_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

function runDeterministicRubric(
  specification: string,
  deliverable: string
): Omit<
  AIVerificationResponse,
  | "dealId"
  | "reportURI"
  | "sigDeadline"
  | "signature"
  | "oracleAddress"
  | "engineMode"
> {
  const stopWords = new Set([
    "deliver",
    "build",
    "create",
    "implement",
    "with",
    "from",
    "that",
    "this",
    "covering",
    "valid",
    "module",
    "exporting",
  ]);
  const specWords = specification
    .toLowerCase()
    .split(/[^a-z0-9çğıöşü]+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
  const uniqueSpecTerms = Array.from(new Set(specWords)).slice(0, 20);
  const delivLower = deliverable.toLowerCase();

  const matchedTerms = uniqueSpecTerms.filter((t) => delivLower.includes(t));
  const coverageRatio =
    uniqueSpecTerms.length > 0
      ? matchedTerms.length / uniqueSpecTerms.length
      : 0.75;

  const hasCodeOrLink =
    /https?:\/\/|github\.com|function\s+|contract\s+|export\s+|const\s+|ipfs:\/\//i.test(
      deliverable
    );
  const hasTestsOrValidation =
    /expect\(|assert\(|passed|verified|coverage|doğrulandı/i.test(deliverable);
  const isSubstantial = deliverable.trim().length >= 140;

  const completeness = Math.min(
    98,
    Math.round(56 + coverageRatio * 30 + (isSubstantial ? 12 : 0))
  );
  const technicalQuality = Math.min(
    97,
    Math.round(54 + (hasCodeOrLink ? 31 : 6) + coverageRatio * 12)
  );
  const securityAndEdgeCases = Math.min(
    96,
    Math.round(48 + (hasTestsOrValidation ? 36 : 10) + (isSubstantial ? 12 : 0))
  );

  const score = Math.round(
    completeness * 0.4 + technicalQuality * 0.35 + securityAndEdgeCases * 0.25
  );

  return {
    score,
    completeness,
    technicalQuality,
    securityAndEdgeCases,
    verdictSummary:
      score >= 85
        ? `Deliverable satisfies core specification criteria (${matchedTerms.length}/${uniqueSpecTerms.length} key terms matched) with verifiable technical artifacts and validation evidence.`
        : `Deliverable only partially satisfies the specification (${matchedTerms.length}/${uniqueSpecTerms.length} key terms matched). Additional implementation evidence or test coverage is required before automated escrow release.`,
    checklist: [
      {
        criterion: "Specification Alignment & Scope Coverage",
        passed: completeness >= 80,
        note: `Matched ${matchedTerms.length} of ${Math.max(1, uniqueSpecTerms.length)} extracted specification terms.`,
      },
      {
        criterion: "Verifiable Artifact / Code / PR Reference",
        passed: hasCodeOrLink,
        note: hasCodeOrLink
          ? "Detected structured code snippet, repository PR, or verifiable URI."
          : "Missing concrete code block, repository reference, or artifact link.",
      },
      {
        criterion: "Testing, Security & Edge-Case Verification",
        passed: hasTestsOrValidation,
        note: hasTestsOrValidation
          ? "Includes unit test assertions, verification logs, or security checks."
          : "No explicit test assertions or audit verification markers found.",
      },
    ],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      dealId,
      chainId,
      escrowAddress,
      specHash,
      deliverableHash,
      specification,
      deliverable,
    } = body as {
      dealId: number;
      chainId: number;
      escrowAddress: Address;
      specHash: Hex;
      deliverableHash: Hex;
      specification: string;
      deliverable: string;
    };

    if (
      dealId === undefined ||
      !chainId ||
      !escrowAddress ||
      !specHash ||
      !deliverableHash ||
      !specification ||
      !deliverable
    ) {
      return NextResponse.json(
        { error: "Missing required verification parameters." },
        { status: 400 }
      );
    }

    let evaluation: Omit<
      AIVerificationResponse,
      | "dealId"
      | "reportURI"
      | "sigDeadline"
      | "signature"
      | "oracleAddress"
      | "engineMode"
    >;
    let engineMode: AIVerificationResponse["engineMode"] =
      "deterministic-rubric-fallback";

    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (geminiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          system_instruction:
            "You are VeriPact AI Oracle, an impartial senior smart-contract and software escrow auditor. Compare the Client Specification against the Provider Deliverable strictly and objectively. Score from 0 to 100.",
          input: `CLIENT SPECIFICATION:\n${specification}\n\nPROVIDER DELIVERABLE:\n${deliverable}`,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                score: { type: "integer" },
                completeness: { type: "integer" },
                technicalQuality: { type: "integer" },
                securityAndEdgeCases: { type: "integer" },
                verdictSummary: { type: "string" },
                checklist: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      criterion: { type: "string" },
                      passed: { type: "boolean" },
                      note: { type: "string" },
                    },
                    required: ["criterion", "passed", "note"],
                  },
                },
              },
              required: [
                "score",
                "completeness",
                "technicalQuality",
                "securityAndEdgeCases",
                "verdictSummary",
                "checklist",
              ],
            },
          },
        });

        if (interaction.output_text) {
          const parsed = JSON.parse(interaction.output_text);
          evaluation = {
            score: Math.max(0, Math.min(100, Number(parsed.score))),
            completeness: Math.max(
              0,
              Math.min(100, Number(parsed.completeness))
            ),
            technicalQuality: Math.max(
              0,
              Math.min(100, Number(parsed.technicalQuality))
            ),
            securityAndEdgeCases: Math.max(
              0,
              Math.min(100, Number(parsed.securityAndEdgeCases))
            ),
            verdictSummary: String(parsed.verdictSummary),
            checklist: Array.isArray(parsed.checklist) ? parsed.checklist : [],
          };
          engineMode = "gemini-4-hydrogen";
        } else {
          evaluation = runDeterministicRubric(specification, deliverable);
        }
      } catch {
        evaluation = runDeterministicRubric(specification, deliverable);
      }
    } else {
      evaluation = runDeterministicRubric(specification, deliverable);
    }

    const rawKey = process.env.AI_ORACLE_PRIVATE_KEY || DEFAULT_DEV_ORACLE_KEY;
    const formattedKey = (
      rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`
    ) as Hex;
    const oracleAccount = privateKeyToAccount(formattedKey);

    const reportDigest = keccak256(
      toHex(
        JSON.stringify({
          dealId,
          score: evaluation.score,
          summary: evaluation.verdictSummary,
        })
      )
    ).slice(0, 18);
    const reportURI = `veripact://audit/${dealId}/${reportDigest}`;
    const sigDeadline = Math.floor(Date.now() / 1000) + 3600;

    const signature = await oracleAccount.signTypedData({
      domain: {
        name: "VeriPactEscrow",
        version: "1",
        chainId,
        verifyingContract: escrowAddress,
      },
      types: {
        AIVerdict: [
          { name: "dealId", type: "uint256" },
          { name: "specHash", type: "bytes32" },
          { name: "deliverableHash", type: "bytes32" },
          { name: "score", type: "uint8" },
          { name: "reportURI", type: "string" },
          { name: "sigDeadline", type: "uint256" },
        ],
      },
      primaryType: "AIVerdict",
      message: {
        dealId: BigInt(dealId),
        specHash,
        deliverableHash,
        score: evaluation.score,
        reportURI,
        sigDeadline: BigInt(sigDeadline),
      },
    });

    const responsePayload: AIVerificationResponse = {
      dealId,
      ...evaluation,
      reportURI,
      sigDeadline,
      signature,
      oracleAddress: oracleAccount.address,
      engineMode,
    };

    return NextResponse.json(responsePayload);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Oracle error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
