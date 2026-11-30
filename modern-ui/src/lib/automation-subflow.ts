import { applyTemplate, type AutomationVars } from './automation-template'
import type { AutomationSequence, SequenceInputParam } from './automation-types'

function validateTypedValue(
  seqName: string,
  inp: SequenceInputParam,
  value: string,
): void {
  if (value === '') return
  switch (inp.type) {
    case 'number': {
      if (!Number.isFinite(Number(value.trim()))) {
        throw new Error(`Call "${seqName}": input "${inp.name}" must be a valid number (got "${value}")`)
      }
      break
    }
    case 'boolean': {
      const lower = value.trim().toLowerCase()
      if (lower !== 'true' && lower !== 'false' && lower !== '1' && lower !== '0') {
        throw new Error(`Call "${seqName}": input "${inp.name}" must be a boolean (true/false/1/0, got "${value}")`)
      }
      break
    }
    case 'json': {
      try {
        JSON.parse(value)
      } catch {
        throw new Error(`Call "${seqName}": input "${inp.name}" must be valid JSON`)
      }
      break
    }
    case 'string':
    default:
      break
  }
}

export function resolveCallSequenceInputs(
  target: AutomationSequence,
  callArgs: Record<string, string> | undefined,
  vars: AutomationVars,
): Record<string, string> {
  const inputs = target.inputs ?? []
  const resolved: Record<string, string> = {}

  for (const inp of inputs) {
    const hasArg = Boolean(
      callArgs &&
        Object.prototype.hasOwnProperty.call(callArgs, inp.name) &&
        callArgs[inp.name] !== '',
    )
    const rawTemplate = hasArg ? callArgs![inp.name]! : (inp.default ?? '')
    const val = rawTemplate !== '' ? applyTemplate(rawTemplate, vars) : ''

    if (inp.required && val.trim() === '') {
      throw new Error(`Call "${target.name}": missing required input "${inp.name}"`)
    }
    validateTypedValue(target.name, inp, val)
    if (val !== '' || hasArg || inp.default !== undefined) {
      resolved[inp.name] = val
    }
  }

  return resolved
}

export function applyCallSequenceOutputs(
  target: AutomationSequence,
  prefix: string | undefined,
  vars: AutomationVars,
): void {
  const cleanPrefix = (prefix ?? '').trim()
  if (!cleanPrefix || !target.outputs?.length) return
  for (const outName of target.outputs) {
    const cleanOut = outName.trim()
    if (!cleanOut) continue
    if (Object.prototype.hasOwnProperty.call(vars, cleanOut)) {
      vars[`${cleanPrefix}${cleanOut}`] = vars[cleanOut]!
    }
  }
}

