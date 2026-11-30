import { Card, Flex, Stack, Text } from '@sanity/ui'
import { useFormValue, type InputProps } from 'sanity'
import { charCount, countNote, type CountNote } from './seo-length'

interface Options {
  /** The text search uses when this field is empty: its document path and its name. */
  fallback?: { path: string[]; label: string }
  /** How to count; defaults to characters as GROQ counts them. */
  count?: (text: string | null | undefined) => number
}

function Counted({ props, note }: { props: InputProps; note: CountNote }) {
  return (
    <Stack space={2}>
      {props.renderDefault(props)}
      {note.over ? (
        <Flex>
          <Card tone="caution" radius={2} paddingX={2} paddingY={2}>
            <Text size={1}>{note.text}</Text>
          </Card>
        </Flex>
      ) : (
        <Text size={1} muted>
          {note.text}
        </Text>
      )}
    </Stack>
  )
}

/** Input that shows its length against a limit, or the length of what an empty field falls back to. */
export function charCountInput(max: number, { fallback, count = charCount }: Options = {}) {
  if (!fallback) {
    return function CharCountInput(props: InputProps) {
      return <Counted props={props} note={countNote(props.value as string | undefined, max, undefined, count)} />
    }
  }
  return function CharCountWithFallbackInput(props: InputProps) {
    const fallbackText = useFormValue(fallback.path) as string | undefined
    const note = countNote(props.value as string | undefined, max, { label: fallback.label, text: fallbackText }, count)
    return <Counted props={props} note={note} />
  }
}
