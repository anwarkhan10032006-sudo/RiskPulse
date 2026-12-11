import type {
  AttackReplayTimeline,
  CrossAccountLink,
  FraudNetworkGraph,
  InvestigationCase,
  MuleClusterIndicator,
  VerificationRecommendation,
} from "../types";

export const SYNTHETIC_INVESTIGATION_CASES: InvestigationCase[] = [];
export const SYNTHETIC_VERIFICATION_RECOMMENDATIONS: VerificationRecommendation[] =
  [];
export const SYNTHETIC_CROSS_ACCOUNT_LINKS: CrossAccountLink[] = [];
export const SYNTHETIC_FRAUD_NETWORK: FraudNetworkGraph = {
  nodes: [],
  edges: [],
  hubs: [],
  clusters: [],
  isSynthetic: false,
  disclaimer:
    "Shared devices, IP addresses, or beneficiaries are investigative indicators only and do not constitute standalone proof of fraud.",
};
export const SYNTHETIC_MULE_CLUSTERS: MuleClusterIndicator[] = [];
export const SYNTHETIC_ATTACK_REPLAY: AttackReplayTimeline = {
  incidentId: "",
  title: "",
  events: [],
  isSynthetic: false,
};
