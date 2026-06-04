# Prompt Improver Token Compression Design

## Goal

Optimize prompts for fewer tokens after correctness is established, while keeping the original prompt as intent context and never accepting a compressed prompt that fails the test set.

## Approved Flow

1. Run the original/base prompt against the selected test set.
2. If it fails, improve failures as today, but instruct the generator to keep prompts concise.
3. Once a prompt passes, run a compression step using:
   - the original/base prompt as intent context,
   - the passing prompt as the candidate to shorten,
   - the test/evaluation history as behavioral constraints.
4. Rerun all test cases on the compressed prompt.
5. Accept the compressed prompt only if it still passes.
6. If the compressed prompt fails, return the last passing prompt.

## Response Shape

Each improvement response should expose prompt-size metadata so the UI can show whether compression saved tokens:

- `final_prompt`: the accepted prompt, either compressed or last passing.
- `token_optimization`: metadata for original, passing, compressed, and final prompt sizes.
- `compression_attempt`: the evaluated compression iteration when compression was attempted.

Token counts are approximate and deterministic, based on prompt text length split into simple token-like chunks. This is sufficient for relative product feedback without adding tokenizer dependencies.

## Constraints

- Preserve `{{input}}` in every user prompt template.
- Do not copy test case inputs, expected outputs, or actual outputs into generated prompts.
- Do not accept token savings if the compressed prompt fails any test case.
- Keep the original prompt available as context to preserve task intent.

