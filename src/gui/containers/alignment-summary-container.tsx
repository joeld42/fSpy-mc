/**
 * fSpy
 * Copyright (c) 2020 - Per Gantelius
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import { connect } from 'react-redux'
import { StoreState } from '../types/store-state'
import { alignmentDescription } from '../store/alignment-summary'
import { Palette } from '../style/palette'

interface AlignmentSummaryProps {
  description: string | null
  status: string | null
}

/** Results panel section: how the image being edited is aligned with the others */
function AlignmentSummary(props: AlignmentSummaryProps) {
  if (!props.description) {
    return null
  }
  const color = props.status === 'unaligned' ? Palette.orange : (props.status === 'unsolved' ? Palette.red : Palette.green)
  return (
    <div className='panel-section bottom-border'>
      <div className='panel-group-title'>Alignment</div>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'baseline' }}>
        <span style={{ flex: '0 0 auto', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: color }} />
        <span>{props.description}</span>
      </div>
    </div>
  )
}

function mapStateToProps(state: StoreState): AlignmentSummaryProps {
  const id = state.activeImageId
  return {
    description: id ? alignmentDescription(state, id) : null,
    status: id ? (state.alignment.images[id]?.status ?? null) : null
  }
}

export default connect(mapStateToProps)(AlignmentSummary)
