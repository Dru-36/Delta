/** One number: a full screen a subject, each with one figure. Lab's plain words. */
import { LAB_COPY } from '../lab/copy'
import type { LookCopy } from '../types'

export const NUMBER_COPY: LookCopy = {
  ...LAB_COPY,
  screen: {
    ...LAB_COPY.screen,
    planHeading: 'Later today',
    foodHeading: 'Fuel',
    trainHeading: 'Training',
  },
}
