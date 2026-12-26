//
//  Motion.swift
//  Sinced2
//
//  Every animation in the app uses one of these four curves, so things that
//  do the same job move the same way. Nothing bounces, nothing blurs in, and
//  a sheet's content arrives with the sheet, not row by row.
//
//  With Reduce Motion on, use `.enter` in place of `.layout`:
//  `reduceMotion ? .enter : .layout`.
//
//  The only exceptions are linear: timers that show time passing (progress
//  rings), the shake that says no, and the widget guide's demo finger.
//  And one toy that bounces on purpose: the app icon carousel, which steps its
//  own springs (Views/AppIcon/IconCarousel.swift).
//

import SwiftUI

extension Animation {
    /// Answers a touch: a pressed button, a selected option
    static let press = Animation.easeOut(duration: 0.15)

    /// Something appears or changes colour in place
    static let enter = Animation.timingCurve(0.23, 1, 0.32, 1, duration: 0.3)

    /// Something leaves. Quicker than arriving, since it's no longer wanted.
    static let exit = Animation.easeOut(duration: 0.18)

    /// Something moves or changes size. A spring, so a tap or drag midway
    /// carries on from where it is.
    static let layout = Animation.spring(duration: 0.4, bounce: 0)
}
