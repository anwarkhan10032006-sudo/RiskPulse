import type {
  AttackReplayTimeline,
  InvestigationCase,
  MuleClusterIndicator,
  VerificationRecommendation,
} from "../types";

export const SYNTHETIC_INVESTIGATION_CASES: InvestigationCase[] = [];
export const SYNTHETIC_VERIFICATION_RECOMMENDATIONS: VerificationRecommendation[] =
  [];
export const SYNTHETIC_MULE_CLUSTERS: MuleClusterIndicator[] = [];
export const SYNTHETIC_ATTACK_REPLAY: AttackReplayTimeline = {
  incidentId: "",
  title: "",
  events: [],
  isSynthetic: false,
};
