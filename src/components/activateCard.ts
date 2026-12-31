export function activateCard(event: KeyboardEvent) {
  event.preventDefault()
  if (!event.repeat && event.currentTarget instanceof HTMLElement) {
    event.currentTarget.click()
  }
}
