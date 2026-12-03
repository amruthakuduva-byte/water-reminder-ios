import SwiftUI
import SceneKit

/// The 3D glass for the picked drink. Drag up or down on it to pour more or less.
struct GlassPicker: View {
    @Binding var amount: Int
    let drink: Drink
    let units: Units

    static let capacity = 500   // ml when the glass is full
    static let step = 25        // the amount snaps to this

    @State private var dragStart: Int?

    var body: some View {
        VStack(spacing: 10) {
            GlassView(drink: drink, fill: Double(amount) / Double(Self.capacity))
                .frame(width: 170, height: 300)
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { value in
                            let start = dragStart ?? amount
                            if dragStart == nil { dragStart = start }
                            // About 280 pt of drag covers the whole glass.
                            let raw = Double(start) - Double(value.translation.height) * Double(Self.capacity) / 280
                            let snapped = Int((raw / Double(Self.step)).rounded()) * Self.step
                            amount = min(max(snapped, Self.step), Self.capacity)
                        }
                        .onEnded { _ in dragStart = nil }
                )

            Text(units.amount(amount))
                .font(.system(size: 17, weight: .bold))
                .foregroundStyle(.white)
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .background(Theme.ink, in: Capsule())
                .contentTransition(.numericText())
                .animation(.snappy, value: amount)

            Label("Drag to pour", systemImage: "chevron.up.chevron.down")
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
        }
        .frame(width: 170)
        .accessibilityElement()
        .accessibilityLabel("Amount")
        .accessibilityValue(units.amount(amount))
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: amount = min(amount + Self.step, Self.capacity)
            case .decrement: amount = max(amount - Self.step, Self.step)
            @unknown default: break
            }
        }
    }
}

/// Where the drink sits inside each glass model, in the model's own units (base at 0).
/// Models: "006_ Kitchen Tools_ Glassware Set" by Average3DmodelEnjoyer, CC Attribution (credited in Settings).
struct GlassModel: Equatable {
    let file: String
    let height: Float      // outer height of the glass
    let outer: Float       // outer radius, used to frame the glass
    let floor: Float       // top of the thick glass bottom
    let top: Float         // highest the drink goes
    let rBottom: Float     // inside radius at the floor
    let rTop: Float        // inside radius at `top`
}

extension Drink {
    var glass: GlassModel {
        switch self {
        case .water, .sparkling:
            GlassModel(file: "glass-water", height: 13.5, outer: 3.0, floor: 1.8, top: 12.8, rBottom: 2.65, rTop: 2.8)
        case .milk:
            GlassModel(file: "glass-milk", height: 16.5, outer: 3.0, floor: 2.2, top: 15.8, rBottom: 2.6, rTop: 2.8)
        case .juice, .smoothie:
            GlassModel(file: "glass-juice", height: 10.25, outer: 4.0, floor: 2.0, top: 9.6, rBottom: 3.0, rTop: 3.75)
        case .tea:
            GlassModel(file: "glass-tea", height: 5.5, outer: 5.5, floor: 0.8, top: 5.0, rBottom: 3.9, rTop: 4.2)
        case .coffee:
            GlassModel(file: "glass-coffee", height: 6.63, outer: 4.5, floor: 1.5, top: 6.1, rBottom: 3.6, rTop: 4.45)
        }
    }
}

/// A SceneKit view with a clear background, so the glass sits right on the sheet.
struct GlassView: UIViewRepresentable {
    let drink: Drink
    let fill: Double   // 0...1

    func makeCoordinator() -> GlassScene { GlassScene() }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = .clear
        view.scene = context.coordinator.scene
        view.pointOfView = context.coordinator.camera
        view.antialiasingMode = .multisampling4X
        view.isPlaying = true
        view.isUserInteractionEnabled = false
        context.coordinator.show(drink, fill: fill)
        return view
    }

    func updateUIView(_ view: SCNView, context: Context) {
        context.coordinator.show(drink, fill: fill)
    }
}

/// Holds the glass, the drink inside it, a camera and soft lights.
final class GlassScene {
    let scene = SCNScene()
    let camera = SCNNode()

    private let holder = SCNNode()
    private var glassNode: SCNNode?
    private let drinkContainer = SCNNode()
    private let liquid = SCNNode()
    private let cone = SCNCone(topRadius: 1, bottomRadius: 1, height: 1)
    private var model: GlassModel?
    private var lastFill: Double = -1

    init() {
        scene.background.contents = UIColor.clear

        let cam = SCNCamera()
        cam.fieldOfView = 26
        cam.zNear = 0.05
        camera.camera = cam
        camera.position = SCNVector3(0, 0.55, 3.1)
        camera.look(at: SCNVector3(0, -0.02, 0))
        scene.rootNode.addChildNode(camera)

        let ambient = SCNNode()
        ambient.light = SCNLight()
        ambient.light?.type = .ambient
        ambient.light?.intensity = 650
        scene.rootNode.addChildNode(ambient)

        let key = SCNNode()
        key.light = SCNLight()
        key.light?.type = .directional
        key.light?.intensity = 900
        key.eulerAngles = SCNVector3(-0.9, 0.5, 0)
        scene.rootNode.addChildNode(key)

        let drinkMaterial = SCNMaterial()
        drinkMaterial.lightingModel = .blinn
        drinkMaterial.specular.contents = UIColor(white: 1, alpha: 0.35)
        drinkMaterial.shininess = 0.4
        cone.radialSegmentCount = 48
        cone.materials = [drinkMaterial]
        liquid.geometry = cone
        liquid.renderingOrder = 0
        drinkContainer.addChildNode(liquid)

        scene.rootNode.addChildNode(holder)
    }

    func show(_ drink: Drink, fill: Double) {
        let next = drink.glass
        if next != model {
            load(next)
            lastFill = -1
        }
        cone.firstMaterial?.diffuse.contents = UIColor(drink.color)
        setFill(min(max(fill, 0), 1), animated: lastFill >= 0)
    }

    private func load(_ m: GlassModel) {
        glassNode?.removeFromParentNode()
        drinkContainer.removeFromParentNode()
        model = m

        guard let url = Bundle.main.url(forResource: m.file, withExtension: "usdz"),
              let source = try? SCNScene(url: url) else { return }
        let group = SCNNode()
        for child in source.rootNode.childNodes { group.addChildNode(child) }
        let glass = group.flattenedClone()

        // SceneKit may or may not convert the model's centimetres, so measure it.
        let (lo, hi) = glass.boundingBox
        let k = max(hi.y - lo.y, 0.0001) / m.height
        glass.position = SCNVector3(-(lo.x + hi.x) / 2, -lo.y, -(lo.z + hi.z) / 2)

        let material = SCNMaterial()
        material.lightingModel = .blinn
        material.diffuse.contents = UIColor(red: 0.86, green: 0.91, blue: 1.0, alpha: 0.22)
        material.specular.contents = UIColor.white
        material.shininess = 0.8
        material.reflective.contents = UIColor(red: 0.55, green: 0.64, blue: 0.80, alpha: 1)
        material.fresnelExponent = 2.2
        material.transparencyMode = .dualLayer
        material.blendMode = .alpha
        material.writesToDepthBuffer = false
        glass.enumerateHierarchy { node, _ in
            if let geometry = node.geometry {
                geometry.materials = Array(repeating: material, count: max(geometry.materials.count, 1))
            }
            node.renderingOrder = 10
        }

        // Fit the glass into a 1 x 1 box in the middle of the view.
        let s = 1 / (k * max(m.height, 2 * m.outer * 0.95))
        holder.scale = SCNVector3(s, s, s)
        holder.position = SCNVector3(0, -0.5 * k * m.height * s, 0)

        drinkContainer.scale = SCNVector3(k, k, k)
        holder.addChildNode(drinkContainer)

        // A slow, gentle sway so it reads as a real object.
        let swing = SCNNode()
        swing.addChildNode(glass)
        let left = SCNAction.rotateTo(x: 0, y: -0.35, z: 0, duration: 3.2, usesShortestUnitArc: true)
        let right = SCNAction.rotateTo(x: 0, y: 0.35, z: 0, duration: 3.2, usesShortestUnitArc: true)
        left.timingMode = .easeInEaseOut
        right.timingMode = .easeInEaseOut
        swing.runAction(.repeatForever(.sequence([left, right])))
        holder.addChildNode(swing)
        glassNode = swing
    }

    private func setFill(_ fill: Double, animated: Bool) {
        guard let m = model else { return }
        lastFill = fill
        let f = Float(fill)
        let height = max((m.top - m.floor) * f, 0.01)
        SCNTransaction.begin()
        SCNTransaction.animationDuration = animated ? 0.25 : 0
        cone.bottomRadius = CGFloat(m.rBottom)
        cone.topRadius = CGFloat(m.rBottom + (m.rTop - m.rBottom) * f)
        cone.height = CGFloat(height)
        liquid.position = SCNVector3(0, m.floor + height / 2, 0)
        SCNTransaction.commit()
    }
}
