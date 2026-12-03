import SwiftUI
import SceneKit
import ModelIO
import SceneKit.ModelIO

/// A real 3D glass, built in code from the drink's `GlassProfile` by spinning its
/// outline around the middle (like a potter's wheel). The drink inside is a 3D mesh
/// that is rebuilt every frame, so it can ripple, tilt and slosh.
///
/// `turn` is how far a finger has dragged sideways (and up/down) on the glass. While it
/// is set the glass follows the finger like a coin in your hand; when it goes back to
/// nil the glass springs back to the front, with a little bounce.
struct Glass3DView: UIViewRepresentable {
    let drink: Drink
    let fill: Double   // 0...1
    var turn: CGSize? = nil

    func makeCoordinator() -> Glass3DScene { Glass3DScene() }

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = .clear
        view.antialiasingMode = .multisampling4X
        view.isUserInteractionEnabled = false
        view.preferredFramesPerSecond = 60
        view.rendersContinuously = true
        view.scene = context.coordinator.scene
        view.pointOfView = context.coordinator.camera
        view.delegate = context.coordinator
        context.coordinator.show(drink, fill: fill)
        context.coordinator.turn(turn)
        view.isPlaying = true
        return view
    }

    func updateUIView(_ view: SCNView, context: Context) {
        context.coordinator.show(drink, fill: fill)
        context.coordinator.turn(turn)
    }
}

final class Glass3DScene: NSObject, SCNSceneRendererDelegate {
    let scene = SCNScene()
    let camera = SCNNode()

    private let spinner = SCNNode()    // turns with your finger, springs back
    private let holder = SCNNode()     // scales the glass to fit
    private let turntable = SCNNode()  // slowly turns the glass
    private let glassNode = SCNNode()
    private let liquidNode = SCNNode()
    private let liquidMaterial = SCNMaterial()
    private let glassMaterial = SCNMaterial()

    private let lock = NSLock()
    private var drink: Drink?
    private var target: Double = 0.5
    private var liquidShape: LiquidShape?
    private let slosh = Slosh()
    private let spin = Spin()

    override init() {
        super.init()
        scene.background.contents = UIColor.clear
        scene.lightingEnvironment.contents = Self.studioImage()
        scene.lightingEnvironment.intensity = 1.0

        let cam = SCNCamera()
        cam.fieldOfView = 24
        cam.zNear = 0.05
        cam.wantsHDR = false
        camera.camera = cam
        camera.position = SCNVector3(0, 0.78, 3.9)
        camera.look(at: SCNVector3(0, -0.03, 0))
        scene.rootNode.addChildNode(camera)

        let key = SCNNode()
        key.light = SCNLight()
        key.light?.type = .directional
        key.light?.intensity = 700
        key.eulerAngles = SCNVector3(-0.8, 0.6, 0)
        scene.rootNode.addChildNode(key)

        let fillLight = SCNNode()
        fillLight.light = SCNLight()
        fillLight.light?.type = .ambient
        fillLight.light?.intensity = 250
        scene.rootNode.addChildNode(fillLight)

        // Clear glass: a light blue-grey tint so it reads on white, see-through,
        // with the studio image as a reflection that shows mostly at the edges.
        glassMaterial.lightingModel = .blinn
        glassMaterial.diffuse.contents = UIColor(red: 0.80, green: 0.86, blue: 0.96, alpha: 1)
        glassMaterial.specular.contents = UIColor.white
        glassMaterial.shininess = 0.9
        glassMaterial.reflective.contents = Self.studioImage()
        glassMaterial.reflective.intensity = 0.7
        glassMaterial.fresnelExponent = 1.8
        glassMaterial.transparency = 0.16
        glassMaterial.transparencyMode = .dualLayer
        glassMaterial.blendMode = .alpha
        glassMaterial.isDoubleSided = false
        glassMaterial.writesToDepthBuffer = false

        // The drink: smooth and a little glossy.
        liquidMaterial.lightingModel = .blinn
        liquidMaterial.specular.contents = UIColor(white: 1, alpha: 0.6)
        liquidMaterial.shininess = 0.6
        liquidMaterial.isDoubleSided = true
        liquidMaterial.transparency = 1

        glassNode.renderingOrder = 10
        liquidNode.renderingOrder = 0
        turntable.addChildNode(liquidNode)
        turntable.addChildNode(glassNode)
        holder.addChildNode(turntable)
        spinner.addChildNode(holder)
        scene.rootNode.addChildNode(spinner)

        let left = SCNAction.rotateTo(x: 0, y: -0.5, z: 0, duration: 3.4, usesShortestUnitArc: true)
        let right = SCNAction.rotateTo(x: 0, y: 0.5, z: 0, duration: 3.4, usesShortestUnitArc: true)
        left.timingMode = .easeInEaseOut
        right.timingMode = .easeInEaseOut
        turntable.runAction(.repeatForever(.sequence([left, right])))
    }

    /// Called from SwiftUI on the main thread.
    func show(_ drink: Drink, fill: Double) {
        lock.lock()
        target = min(max(fill, 0), 1)
        let changed = drink != self.drink
        self.drink = drink
        lock.unlock()
        if changed { build(drink) }
    }

    /// Called from SwiftUI on the main thread with the finger's drag, or nil when let go.
    func turn(_ drag: CGSize?) {
        lock.lock()
        spin.drag = drag
        lock.unlock()
        // The gentle idle sway waits while you hold the glass.
        turntable.isPaused = drag != nil
    }

    private func build(_ drink: Drink) {
        liquidMaterial.diffuse.contents = UIColor(drink.color)
        // A little glow so the colour stays bright behind the glass.
        liquidMaterial.emission.contents = UIColor(drink.soft)
        liquidMaterial.emission.intensity = 0.35
        glassNode.childNodes.forEach { $0.removeFromParentNode() }
        glassNode.geometry = nil
        liquidNode.position = SCNVector3Zero
        if let model = drink.model, buildModel(model) { return }

        let p = drink.profile

        // Fit the glass into a 1 x 1 box in the middle of the view.
        let height = p.bottom - p.top
        var maxR: CGFloat = 0
        for i in 0...40 { maxR = max(maxR, p.radius(p.top + height * CGFloat(i) / 40)) }
        let extra: CGFloat = p.handle == nil ? 0 : 24
        let s = Float(1 / max(height, 2 * (maxR + extra) * 0.95))
        holder.scale = SCNVector3(s, s, s)
        holder.position = SCNVector3(0, -0.5 * Float(height) * s, 0)

        let glass = Self.glassGeometry(p)
        glass.materials = [glassMaterial]
        glassNode.geometry = glass

        if let handle = p.handle {
            // A mug handle: a ring half sunk into the side.
            let h = handle.upperBound - handle.lowerBound
            let ring = SCNTorus(ringRadius: h / 2, pipeRadius: 4.2)
            ring.ringSegmentCount = 64
            ring.pipeSegmentCount = 24
            ring.materials = [glassMaterial]
            let node = SCNNode(geometry: ring)
            let midY = (handle.lowerBound + handle.upperBound) / 2
            node.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            node.position = SCNVector3(Float(p.radius(midY) + h / 2 - 8), Float(p.bottom - midY), 0)
            node.renderingOrder = 10
            glassNode.addChildNode(node)
        }

        let shape = LiquidShape(floor: Float(p.bottom - p.floor), full: Float(p.bottom - p.fullY)) { y in
            let v = p.bottom - CGFloat(y)
            return max(Float(p.radius(v) - p.wall) - 0.6, 0.5)
        }
        lock.lock()
        liquidShape = shape
        lock.unlock()
    }

    /// Uses a downloaded glass model, with our own glass material and the drink inside it.
    private func buildModel(_ model: ModelGlass) -> Bool {
        guard let url = Bundle.main.url(forResource: model.file, withExtension: "usdz") else { return false }
        let asset = MDLAsset(url: url)
        let source = SCNScene(mdlAsset: asset)
        let loaded = SCNNode()
        for child in source.rootNode.childNodes { loaded.addChildNode(child) }
        // The file is baked to be 3 m tall, base at 0, centred (see Models3D). Scale to our units.
        guard Self.bounds(of: loaded).1.y > 0.0001 else { return false }
        let k = model.height / 3
        loaded.scale = SCNVector3(k, k, k)
        loaded.position = SCNVector3Zero
        loaded.enumerateHierarchy { node, _ in
            if let geometry = node.geometry {
                geometry.materials = Array(repeating: glassMaterial, count: max(geometry.materials.count, 1))
            }
            node.renderingOrder = 10
        }
        glassNode.addChildNode(loaded)

        let s = 1 / max(model.height, 2 * model.radius * 0.95)
        holder.scale = SCNVector3(s, s, s)
        holder.position = SCNVector3(0, -0.5 * model.height * s, 0)

        lock.lock()
        liquidShape = model.liquid
        lock.unlock()
        return true
    }

    /// The box around every mesh under `root`, in `root`'s own space.
    private static func bounds(of root: SCNNode) -> (SCNVector3, SCNVector3) {
        var lo = SCNVector3(Float.greatestFiniteMagnitude, Float.greatestFiniteMagnitude, Float.greatestFiniteMagnitude)
        var hi = SCNVector3(-Float.greatestFiniteMagnitude, -Float.greatestFiniteMagnitude, -Float.greatestFiniteMagnitude)
        var found = false
        root.enumerateHierarchy { node, _ in
            guard node.geometry != nil else { return }
            let (a, b) = node.boundingBox
            for x in [a.x, b.x] { for y in [a.y, b.y] { for z in [a.z, b.z] {
                let p = node.convertPosition(SCNVector3(x, y, z), to: root)
                lo = SCNVector3(min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z))
                hi = SCNVector3(max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z))
                found = true
            } } }
        }
        return found ? (lo, hi) : (SCNVector3Zero, SCNVector3Zero)
    }

    // MARK: Per frame

    func renderer(_ renderer: SCNSceneRenderer, updateAtTime time: TimeInterval) {
        lock.lock()
        let shape = liquidShape
        let goal = target
        let turned = spin.step(at: time)
        lock.unlock()
        spinner.eulerAngles = SCNVector3(Float(turned.pitch), Float(turned.yaw), 0)
        guard let shape else { return }
        let state = slosh.step(to: goal, at: time, calm: false)
        // Spinning the glass stirs the surface a little.
        let ripple = state.ripple + min(turned.speed * 0.5, 2.5)
        liquidNode.geometry = Self.liquidGeometry(shape, level: state.level, tilt: state.tilt,
                                                  ripple: ripple, time: time, material: liquidMaterial)
    }

    // MARK: Geometry

    /// One piece of the outline, in profile space: r outward, y up from the bottom of the glass.
    private struct Strip {
        var points: [(r: Float, y: Float)]
        /// Height tweak per point and angle (used for the drink's wavy top).
        var offset: ((Int, Float) -> Float)? = nil
    }

    private static let segments = 72

    /// Spins the strips around the y axis into one mesh with smooth normals.
    private static func lathe(_ strips: [Strip]) -> SCNGeometry {
        var vertices: [SCNVector3] = []
        var normals: [SCNVector3] = []
        var indices: [UInt32] = []
        let n = segments

        for strip in strips {
            let pts = strip.points
            guard pts.count >= 2 else { continue }
            let base = UInt32(vertices.count)
            for (i, pt) in pts.enumerated() {
                // The outline's normal: the direction it travels, turned a quarter.
                let a = pts[max(i - 1, 0)], b = pts[min(i + 1, pts.count - 1)]
                var nr = -(b.y - a.y), ny = b.r - a.r
                let len = max(sqrt(nr * nr + ny * ny), 0.0001)
                nr /= len; ny /= len
                for j in 0...n {
                    let angle = Float(j) / Float(n) * 2 * .pi
                    let c = cos(angle), s = sin(angle)
                    let dy = strip.offset?(i, angle) ?? 0
                    vertices.append(SCNVector3(pt.r * c, pt.y + dy, pt.r * s))
                    normals.append(SCNVector3(nr * c, ny, nr * s))
                }
            }
            let row = UInt32(n + 1)
            for i in 0..<(pts.count - 1) {
                for j in 0..<n {
                    let a = base + UInt32(i) * row + UInt32(j)
                    let b = a + row
                    indices += [a, b, a + 1, a + 1, b, b + 1]
                }
            }
        }
        let element = SCNGeometryElement(indices: indices, primitiveType: .triangles)
        return SCNGeometry(sources: [SCNGeometrySource(vertices: vertices), SCNGeometrySource(normals: normals)],
                           elements: [element])
    }

    private static func glassGeometry(_ p: GlassProfile) -> SCNGeometry {
        func y(_ v: CGFloat) -> Float { Float(p.bottom - v) }   // flip: up is positive
        func r(_ v: CGFloat) -> Float { Float(p.radius(v)) }
        func inner(_ v: CGFloat) -> Float { max(r(v) - Float(p.wall), 0.5) }
        let steps = 60

        // Outside, from the rim down to the bottom.
        let outer = Strip(points: (0...steps).map { i -> (r: Float, y: Float) in
            let v = p.top + (p.bottom - p.top) * CGFloat(i) / CGFloat(steps)
            return (r(v), y(v))
        })
        // Underneath, out to the middle.
        let under = Strip(points: (0...12).map { i -> (r: Float, y: Float) in
            let t = Float(i) / 12
            return (r(p.bottom) * (1 - t), y(p.bottom))
        })
        // The floor inside, from the middle out.
        let floor = Strip(points: (0...12).map { i -> (r: Float, y: Float) in
            let t = Float(i) / 12
            return (inner(p.floor) * t, y(p.floor))
        })
        // Inside wall, from the floor up to the rim.
        let wall = Strip(points: (0...steps).map { i -> (r: Float, y: Float) in
            let v = p.floor - (p.floor - p.top) * CGFloat(i) / CGFloat(steps)
            return (inner(v), y(v))
        })
        // The rounded rim joining inside to outside.
        let rimIn = inner(p.top), rimOut = r(p.top)
        let mid = (rimIn + rimOut) / 2, half = (rimOut - rimIn) / 2
        let rim = Strip(points: (0...10).map { i -> (r: Float, y: Float) in
            let a = Float.pi - Float.pi * Float(i) / 10
            return (mid + half * cos(a), y(p.top) + half * sin(a))
        })
        return lathe([outer, under, floor, wall, rim])
    }

    private static func liquidGeometry(_ shape: LiquidShape, level: Double, tilt: Double, ripple: Double,
                                       time: Double, material: SCNMaterial) -> SCNGeometry {
        let topY = shape.floor + Float(max(level, 0.02)) * (shape.full - shape.floor)
        let floorY = shape.floor + 0.3
        let rTop = shape.inner(topY)
        let t = Float(time), tl = Float(tilt), rp = Float(ripple)

        func wave(_ r: Float, _ angle: Float) -> Float {
            let edge = r / max(rTop, 0.001)
            return tl * r * cos(angle)
                + rp * edge * (0.6 * sin(3 * angle + t * 2.4) + 0.4 * sin(5 * angle - t * 3.1))
                + rp * 0.5 * sin(r * 0.35 - t * 3)
        }

        // The wavy top, from the middle out to the glass.
        let ringCount = 12
        let topPoints: [(r: Float, y: Float)] = (0...ringCount).map { i -> (r: Float, y: Float) in (rTop * Float(i) / Float(ringCount), topY) }
        let top = Strip(points: topPoints, offset: { i, angle in wave(topPoints[i].r, angle) })

        // The side, following the glass down to the floor; the top edge moves with the waves.
        let steps = 24
        let sidePoints: [(r: Float, y: Float)] = (0...steps).map { i -> (r: Float, y: Float) in
            let y = topY - (topY - floorY) * Float(i) / Float(steps)
            return (shape.inner(y), y)
        }
        let side = Strip(points: sidePoints, offset: { i, angle in
            let fade = 1 - Float(i) / Float(steps)
            return wave(rTop, angle) * fade
        })
        let rFloor = shape.inner(floorY)
        let bottom = Strip(points: (0...6).map { i -> (r: Float, y: Float) in (rFloor * (1 - Float(i) / 6), floorY) })

        let geometry = lathe([top, side, bottom])
        geometry.materials = [material]
        return geometry
    }

    // MARK: Lighting

    /// A soft studio: light grey room with two tall softboxes and a bright ceiling,
    /// which is what gives the glass its white streaks.
    private static func studioImage() -> UIImage {
        let size = CGSize(width: 1024, height: 512)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let colors = [UIColor(white: 0.95, alpha: 1).cgColor, UIColor(white: 0.62, alpha: 1).cgColor,
                          UIColor(white: 0.45, alpha: 1).cgColor] as CFArray
            let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 0.5, 1])!
            cg.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            UIColor.white.setFill()
            cg.fill(CGRect(x: 0, y: 0, width: size.width, height: 60))
            UIBezierPath(roundedRect: CGRect(x: 180, y: 110, width: 70, height: 260), cornerRadius: 20).fill()
            UIBezierPath(roundedRect: CGRect(x: 690, y: 130, width: 40, height: 220), cornerRadius: 16).fill()
            UIColor(white: 1, alpha: 0.7).setFill()
            UIBezierPath(roundedRect: CGRect(x: 440, y: 150, width: 30, height: 180), cornerRadius: 12).fill()
        }
    }
}

/// Where the drink can go inside a glass, measured up from the bottom of the glass.
struct LiquidShape {
    let floor: Float                 // where the drink sits
    let full: Float                  // the highest it goes
    let inner: (Float) -> Float      // inside radius at a height
}

/// A downloaded 3D glass and the space inside it (measured from the model).
struct ModelGlass {
    let file: String
    let height: Float     // we scale the model to this height
    let radius: Float     // its widest outer radius at that height
    let liquid: LiquidShape
}

extension Drink {
    var model: ModelGlass? {
        switch self {
        case .water, .sparkling:
            // "French Water Glass" by deadlygeek, CC BY 4.0 (credited in Settings). 300 tall.
            // Inside radius measured from the model's faceted wall, kept just inside the flats.
            let table: [(y: Float, r: Float)] = [(20, 68), (28, 78), (40, 88), (100, 90), (140, 94), (170, 99),
                                                 (200, 107), (226, 116)]
            return ModelGlass(file: "glass-french", height: 300, radius: 130,
                              liquid: LiquidShape(floor: 20, full: 222) { y in
                                  guard let i = table.firstIndex(where: { $0.y >= y }) else { return table.last!.r }
                                  if i == 0 { return table[0].r }
                                  let a = table[i - 1], b = table[i]
                                  return a.r + (b.r - a.r) * (y - a.y) / (b.y - a.y)
                              })
        default:
            return nil
        }
    }
}

/// A tiny physics step: the level springs toward the target, and quick changes
/// make the surface tilt and wobble before it settles.
final class Slosh {
    private var level: Double = -1
    private var velocity: Double = 0
    private var tilt: Double = 0
    private var tiltVelocity: Double = 0
    private var last: Double = 0

    func step(to target: Double, at now: Double, calm: Bool) -> (level: Double, tilt: Double, ripple: Double) {
        if level < 0 || calm {
            level = target
            last = now
            return (target, 0, calm ? 0 : 0.8)
        }
        let dt = min(max(now - last, 0), 1.0 / 30)
        last = now

        // Level: a soft spring.
        let k = 70.0, c = 13.0
        let accel = k * (target - level) - c * velocity
        velocity += accel * dt
        level += velocity * dt

        // Tilt: pushed by the pour, then wobbles back to flat.
        let kt = 110.0, ct = 3.2
        let tiltAccel = -kt * tilt - ct * tiltVelocity - accel * 0.012
        tiltVelocity += tiltAccel * dt
        tilt = min(max(tilt + tiltVelocity * dt, -0.22), 0.22)

        let ripple = 0.8 + min(abs(tiltVelocity) * 1.6, 3.5)
        return (min(max(level, 0), 1.02), tilt, ripple)
    }
}

/// The finger turn, like Wealthsimple's coin: while you drag, the glass follows your
/// finger (with a soft limit so it never flips right over); let go and it springs back
/// to the front with a little overshoot.
final class Spin {
    var drag: CGSize?

    // Tweak these to change the feel.
    static let pointsPerTurn: Double = 110     // drag this far for about one radian (57°)
    static let maxYaw: Double = 1.5            // soft limit, side to side (radians)
    static let maxPitch: Double = 0.35         // soft limit, tipping towards you
    static let stiffness: Double = 90          // higher = snaps back faster
    static let damping: Double = 9             // lower = more wobble when it lands

    private var yaw: Double = 0, pitch: Double = 0
    private var yawVelocity: Double = 0, pitchVelocity: Double = 0
    private var last: Double = -1

    func step(at now: Double) -> (yaw: Double, pitch: Double, speed: Double) {
        let dt = last < 0 ? 0 : min(max(now - last, 0), 1.0 / 30)
        last = now
        guard dt > 0 else { return (yaw, pitch, 0) }

        if let drag {
            // Follow the finger closely, but softly limited (rubber band near the edge).
            let targetYaw = Self.maxYaw * tanh(Double(drag.width) / Self.pointsPerTurn / Self.maxYaw)
            let targetPitch = Self.maxPitch * tanh(Double(drag.height) / Self.pointsPerTurn / Self.maxPitch)
            let follow = min(dt * 22, 1)
            let newYaw = yaw + (targetYaw - yaw) * follow
            let newPitch = pitch + (targetPitch - pitch) * follow
            yawVelocity = (newYaw - yaw) / dt
            pitchVelocity = (newPitch - pitch) / dt
            yaw = newYaw
            pitch = newPitch
        } else {
            // Spring back to rest, keeping the speed it was let go with.
            yawVelocity += (-Self.stiffness * yaw - Self.damping * yawVelocity) * dt
            pitchVelocity += (-Self.stiffness * pitch - Self.damping * pitchVelocity) * dt
            yaw += yawVelocity * dt
            pitch += pitchVelocity * dt
            if abs(yaw) < 0.0005 && abs(yawVelocity) < 0.001 { yaw = 0; yawVelocity = 0 }
            if abs(pitch) < 0.0005 && abs(pitchVelocity) < 0.001 { pitch = 0; pitchVelocity = 0 }
        }
        return (yaw, pitch, abs(yawVelocity) + abs(pitchVelocity))
    }
}
