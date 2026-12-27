/** Your body: the day read off a figure. Lab's plain words, with an athlete's names for food and training. */
import { LAB_COPY } from '../lab/copy'
import type { LookCopy } from '../types'

export const BODY_COPY: LookCopy = {
  ...LAB_COPY,
  screen: {
    ...LAB_COPY.screen,
    planHeading: 'Later today',
    foodHeading: 'Fuel',
    trainHeading: 'Training',
  },
}
