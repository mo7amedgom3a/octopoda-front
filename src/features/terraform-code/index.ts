// Agent-authored Terraform (A11): code revisions, sandbox verdicts, diffs, approve / edit.
export { TerraformCodeControls } from './components/TerraformCodeControls'
export { CodeReview } from './components/CodeReview'
export {
  codeKeys,
  terraformCodeDiffQuery,
  terraformCodeQuery,
  terraformCodesQuery,
  useApproveCode,
  useEditCode,
  useGenerateCode,
  useRejectCode,
  type GenerateMode,
} from './api'
export {
  CODE_HINT,
  CODE_LABEL,
  approveBlocker,
  changedFiles,
  codeState,
  codeStepsText,
  diagnostics,
  location,
  patchLines,
  pendingCode,
  planCountsText,
  verdict,
  type CodeState,
} from './lib/code'
