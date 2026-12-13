import rawTraceData from './l0_trace_cloud.json';

export interface LayerNormProfileRow {
  layer: number;
  mean: number;
  p50: number;
  p90: number;
  p99: number;
  max: number;
}

export interface L0TracePoint {
  id: number;
  cand_idx: number;
  tok_pos: number;
  tok: string;
  x: number;
  y: number;
  z: number;
  norm: number;
  is_outlier: boolean;
  d_min: number;
  price: number | null;
  weight: number;
  mult: number;
  is_recip: boolean;
  recip_partner_id: number | null;
  recip_role: 'none' | 'winner' | 'loser';
  deleted_standard: boolean;
  deleted_witness: boolean;
  d_assigned_standard: number | null;
  d_assigned_witness: number | null;
  jump_standard: number;
  jump_witness: number;
}

export interface ReciprocalPair {
  pair_id: number;
  i: number;
  j: number;
  winner_id: number;
  loser_id: number;
  key_l2_dist: number;
  key_cos_sim: number;
  u_dist_sq: number;
  price_i: number;
  price_j: number;
  weight_i: number;
  weight_j: number;
  both_deleted_standard: boolean;
  preserved_by_witness: boolean;
  max_jump_standard: number;
  max_jump_witness: number;
}

export interface DeepLayerPoint {
  id: number;
  tok_pos: number;
  tok: string;
  x: number;
  y: number;
  z: number;
  norm: number;
}

export interface L0TraceCloudV1 {
  schema: 'cf_v10_l0_trace_cloud_v1';
  provenance: {
    model: string;
    dtype: string;
    device: string;
    repo: string;
    git_commit: string;
    script: string;
    doc_id: string;
    doc_len: number;
    split: string;
    budget_pct: number;
    l0_slot_cap: number;
    compaction_call_captured: number;
    kv_head: number;
    deep_layer_id: number;
    n_l0_points: number;
    n_l0_exported_pairs: number;
    n_deep_points: number;
    doc_l0_norm_p99: number;
    doc_l1_35_mean_p99: number;
    doc_l1_35_median_p99: number;
    l0_pca_explained_variance_ratio: [number, number, number];
    deep_pca_explained_variance_ratio: [number, number, number];
    wall_sec: number;
    note: string;
  };
  layer_norm_profile: LayerNormProfileRow[];
  l0_compaction_snapshot: {
    layer: number;
    kv_head: number;
    compaction_call: number;
    total_candidates: number;
    slot_cap: number;
    n_displaced: number;
    total_reciprocal_pairs: number;
    reciprocal_pairs_both_deleted_standard: number;
    reciprocal_pairs_both_deleted_witness: number;
    jump_gt_1e4_pct_standard: number;
    jump_gt_1e4_pct_witness: number;
    mean_vec_norm: number;
    norm_p50: number;
    norm_p90: number;
    norm_p95: number;
    norm_p99: number;
    norm_max: number;
    pca_explained_variance_ratio: [number, number, number];
    pca_total_explained_3d: number;
    points: L0TracePoint[];
    reciprocal_pairs: ReciprocalPair[];
  };
  deep_layer_cloud: {
    layer: number;
    kv_head: number;
    mean_vec_norm: number;
    norm_p50: number;
    norm_p90: number;
    norm_p99: number;
    norm_max: number;
    pca_explained_variance_ratio: [number, number, number];
    pca_total_explained_3d: number;
    points: DeepLayerPoint[];
  };
  meta: {
    locked_paper_metrics: {
      layer0_vs_deep: {
        l0_key_norm_p99: number;
        l1_35_key_norm_p99: number;
        l0_precision: string;
        l1_35_precision: string;
        l0_bytes_per_slot: number;
        l1_35_bytes_per_slot: number;
        q4_raw_reduction_factor: number;
        q4_outer_bin_saturation_pct: number;
      };
      audit_a_cf_witness: {
        n_docs: number;
        reciprocal_pair_deletions_before: number;
        reciprocal_pair_deletions_after: number;
        l0_distance_jumps_gt_1e4_before_pct: number;
        l0_distance_jumps_gt_1e4_after_pct: number;
        l0_out_rel_l2_before: number;
        l0_out_rel_l2_after: number;
        l0_out_rel_l2_reduction_pct: number;
        cf_witness_extra_bytes: number;
        cf_witness_val_l0_out_rel_l2: number;
        cf_witness_val_reduction_pct: number;
        cf_witness_val_extra_bytes_per_head: number;
        l0_ev_before: number;
        l0_ev_after_witness: number;
        l0_ev_after_witness_val: number;
        l0_em_before: number;
        l0_em_after_witness: number;
      };
      scene1_budget_and_architecture: {
        compression_range: string;
        cap_16k_pct: number;
        cap_4k_pct: number;
        n_sinks: number;
        local_window_16k: number;
        local_window_4k: number;
        l0_bf16_slots_16k: number;
        l1_35_q4_slots_16k: number;
        l0_bf16_slots_4k: number;
        l1_35_q4_slots_4k: number;
        raw_id_ring_bytes_per_tok: number;
        raw_id_ring_overhead_bytes: number;
        replay_budget_tokens_4k: number;
        replay_budget_tokens_16k: number;
        target_budget_bytes_16k: number;
        nominal_budget_bytes_16k: number;
        target_budget_bytes_4k: number;
        nominal_budget_bytes_4k: number;
      };
      scene3_confirm_v08_results: {
        n_per_task: number;
        n_boot: number;
        seed: number;
        h5_label: string;
        h5_diff_pp: number;
        h5_ci_pp: [number, number];
        h5_p_holm: number;
        h5_sig: boolean;
        h6_label: string;
        h6_diff_pp: number;
        h6_ci_pp: [number, number];
        h6_p_holm: number;
        h6_sig: boolean;
        qwen_16k_m4c: Record<string, number>;
        qwen_16k_ruler6: Record<string, number>;
      };
    };
  };
}

export const L0_TRACE_CLOUD = rawTraceData as unknown as L0TraceCloudV1;
