//
//  ViewModifiers.swift
//  Sinced2
//
//  Reusable view modifiers for consistent styling
//

import SwiftUI

/// Primary button style
struct PrimaryButtonStyle: ButtonStyle {
    var color: Color = .primaryGreen
    
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.scaledText(.body, weight: .semibold))
            .foregroundColor(.white)
            .frame(maxWidth: .infinity)
            .frame(height: 56)
            .background(
                RoundedRectangle(cornerRadius: Radius.medium)
                    .fill(color)
            )
            .scaleEffect(configuration.isPressed ? 0.98 : 1.0)
            .animation(.press, value: configuration.isPressed)
    }
}
