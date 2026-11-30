import { Card, Flex, Stack, Text } from '@sanity/ui'
import { useFormValue, type InputProps } from 'sanity'
import { countNote, type CountNote } from './seo-length'

interface Fallback {
  /** Document path of the text search uses when this field is empty. */
  path: string[]
  label: string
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

/** Input that shows its length against a soft limit, and what an empty field falls back to. */
export function charCountInput(max: number, fallback?: Fallback) {
  if (!fallback) {
    return function CharCountInput(props: InputProps) {
      return <Counted props={props} note={countNote(props.value as string | undefined, max)} />
    }
  }
  return function CharCountWithFallbackInput(props: InputProps) {
    const fallbackText = useFormValue(fallback.path) as string | undefined
    const note = countNote(props.value as string | undefined, max, { label: fallback.label, text: fallbackText })
    return <Counted props={props} note={note} />
  }
}
