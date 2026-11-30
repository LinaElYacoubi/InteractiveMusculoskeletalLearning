import bpy, math
from mathutils import Euler
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GLB = ROOT / 'web-app' / 'public' / 'assets' / 'INNOVA-Musculoskeletal-Rig.glb'
BLEND = ROOT / 'blender-source' / 'INNOVA-Movement-Atlas-Hand-Animations.blend'

# First run: use this project's current exported rig and its four body clips.
# Later runs: reopen the editable source and rebuild only the nine hand/wrist clips.
if BLEND.exists():
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
else:
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(GLB))

arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE' and o.name == 'INNOVA_Movement_Rig')
scene = bpy.context.scene
scene.render.fps = 24

required = ['hand.R'] + [f'finger{d}.{part}.R' for d in range(2,6) for part in ('proximal','middle','distal')] + ['finger1.proximal.R','finger1.distal.R']
missing = [name for name in required if arm.pose.bones.get(name) is None]
if missing:
    raise RuntimeError('Target rig is missing right-hand bones: ' + ', '.join(missing))

def bind_extrinsic_finger_tendons():
    """Blend right extrinsic tendon tips onto the phalanges they cross.

    The source rig had these long tendon meshes weighted only to hand.R. This
    leaves them visually behind when the phalanges curl. Keep forearm muscle
    bellies on their existing weights and transfer a smoothly distance-scaled
    share of hand.R weight to the nearest finger segment near the hand.
    """
    finger_bones = {
        d: [arm.data.bones.get(f'finger{d}.{part}.R') for part in
            (('proximal','distal') if d == 1 else ('proximal','middle','distal'))]
        for d in range(1,6)
    }
    # Select the digits each named tendon actually serves.
    def digits_for(name):
        n = name.lower()
        # Short hand muscles were anchored only to the palm in the source rig.
        # Give each intrinsic muscle a phalange target so it follows the digit
        # it acts on. The ordinal numbering maps lumbricals to digits 2-5.
        ordinal = next((int(ch.rstrip('stndrh')) for ch in n.split() if ch.rstrip('stndrh').isdigit()), None)
        if 'lumbrical' in n and ordinal in (1,2,3,4): return (ordinal+1,)
        if 'dorsal interosse' in n and ordinal in (1,2,3,4): return (ordinal+1,)
        if 'palmar interosse' in n and ordinal in (1,2,3): return ((2,4,5)[ordinal-1],)
        if any(key in n for key in ('abductor digiti minimi','flexor digiti minimi','opponens digiti minimi')): return (5,)
        if any(key in n for key in ('abductor pollicis','adductor pollicis','opponens pollicis','flexor pollicis brevis')): return (1,)
        if 'extensor indicis' in n: return (2,)
        if 'extensor digiti minimi' in n: return (5,)
        if 'pollicis' in n: return (1,)
        if any(key in n for key in ('flexor digitorum profundus', 'flexor digitorum superficialis', 'extensor digitorum')): return (2,3,4,5)
        return ()

    changed = 0
    for obj in bpy.data.objects:
        if obj.type != 'MESH' or not obj.name.lower().startswith('muscle | '):
            continue
        if obj.name.lower().endswith('.l') or 'mirrored left' in obj.name.lower():
            continue
        served = digits_for(obj.name)
        if not served:
            continue
        intrinsic = any(key in obj.name.lower() for key in ('lumbrical','interosse','abductor digiti minimi','flexor digiti minimi','opponens digiti minimi','abductor pollicis','adductor pollicis','opponens pollicis','flexor pollicis brevis'))
        max_distance = 0.045 if intrinsic else 0.020
        max_share = 0.72 if intrinsic else 0.68
        groups = {g.name: g for g in obj.vertex_groups}
        groups_by_index = {g.index: g for g in obj.vertex_groups}
        hand_group = groups.get('hand.R')
        if hand_group is None:
            continue
        candidates = [b for d in served for b in finger_bones[d] if b is not None]
        finger_groups = {b.name: groups.get(b.name) for b in candidates}
        # Include all served groups when restoring weight sums on repeated runs.
        for vertex in obj.data.vertices:
            weights = {groups_by_index[item.group].name: item.weight for item in vertex.groups
                       if item.group in groups_by_index}
            # Find the current hand/finger weight pool. This makes the operation
            # deterministic if this source file is rebuilt more than once.
            pool = weights.get('hand.R', 0.0) + sum(weights.get(b.name, 0.0) for b in candidates)
            if pool <= 1e-6:
                continue
            point = obj.matrix_world @ vertex.co
            best = None
            for bone in candidates:
                head = arm.matrix_world @ bone.head_local
                tail = arm.matrix_world @ bone.tail_local
                delta = tail - head
                t = max(0.0, min(1.0, (point-head).dot(delta) / max(delta.length_squared, 1e-12)))
                distance = (point - (head + t*delta)).length
                if best is None or distance < best[0]:
                    best = (distance, bone)
            if best is None or best[0] >= max_distance:
                continue
            distance, target = best
            # Smoothstep weight transfer keeps distant muscle bellies anchored.
            u = max(0.0, min(1.0, 1.0 - distance/max_distance))
            share = max_share * u*u*(3.0 - 2.0*u)
            if share <= 0:
                continue
            if hand_group:
                hand_group.add([vertex.index], pool*(1.0-share), 'REPLACE')
            for bone in candidates:
                group = finger_groups.get(bone.name)
                if group:
                    group.remove([vertex.index])
            target_group = groups.get(target.name)
            if target_group is None:
                target_group = obj.vertex_groups.new(name=target.name)
                groups[target.name] = target_group
                finger_groups[target.name] = target_group
            target_group.add([vertex.index], pool*share, 'REPLACE')
            changed += 1
    return changed

tendon_vertices = bind_extrinsic_finger_tendons()
print('REWEIGHTED EXTRINSIC TENDON VERTICES', tendon_vertices)

def set_rotation(name, xyz):
    pb = arm.pose.bones[name]
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = Euler(tuple(math.radians(v) for v in xyz), 'XYZ').to_quaternion()

def clamp(value, low, high):
    return max(low, min(high, float(value)))

def key_hand(frame, digits=None, wrist=(0,0,0), splay=None):
    digits = digits or {}
    splay = splay or {}
    wrist = (clamp(wrist[0], -30, 30), clamp(wrist[1], -10, 10), clamp(wrist[2], -15, 15))
    set_rotation('hand.R', wrist)
    arm.pose.bones['hand.R'].keyframe_insert(data_path='rotation_quaternion', frame=frame, group='Right hand and wrist')
    for digit in range(1,6):
        if digit == 1:
            proximal, distal = digits.get(1, (0,0))
            names = ['finger1.proximal.R','finger1.distal.R']
            set_rotation(names[0], (clamp(proximal,0,55),0,clamp(splay.get(1,18 if proximal else 0),-25,25)))
            set_rotation(names[1], (clamp(distal,0,80),0,0))
        else:
            proximal, middle, distal = digits.get(digit, (0,0,0))
            names = [f'finger{digit}.proximal.R',f'finger{digit}.middle.R',f'finger{digit}.distal.R']
            set_rotation(names[0], (clamp(proximal,0,80),0,clamp(splay.get(digit,0),-12,12)))
            set_rotation(names[1], (clamp(middle,0,105),0,0))
            set_rotation(names[2], (clamp(distal,0,82),0,0))
        for name in names:
            arm.pose.bones[name].keyframe_insert(data_path='rotation_quaternion', frame=frame, group='Right hand and wrist')

def add_action(name, keys, end):
    if bpy.data.actions.get(name):
        bpy.data.actions.remove(bpy.data.actions[name])
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = action
    slot = action.slots.new('OBJECT', arm.name)
    arm.animation_data.action_slot = slot
    action.use_frame_range = True
    action.frame_start = 1
    action.frame_end = end
    for frame, params in keys:
        key_hand(frame, **params)
    for layer in action.layers:
        for strip in layer.strips:
            bag = strip.channelbag(slot)
            if bag:
                for curve in bag.fcurves:
                    for point in curve.keyframe_points:
                        point.interpolation = 'BEZIER'
                        point.handle_left_type = 'AUTO_CLAMPED'
                        point.handle_right_type = 'AUTO_CLAMPED'
    return action

# Whole-hand opening, curl into a fist, hold, and release.
add_action('Hand_OpenClose_R',[(1,{}),(10,{'digits':{2:(24,34,24),3:(26,36,26),4:(25,36,26),5:(22,32,24),1:(18,12)}}),(20,{'digits':{2:(65,90,68),3:(70,94,72),4:(68,92,72),5:(62,86,68),1:(38,30)},'splay':{1:20}}),(30,{'digits':{2:(65,90,68),3:(70,94,72),4:(68,92,72),5:(62,86,68),1:(38,30)},'splay':{1:20}}),(42,{})],42)

# Sequential curling of index through little finger.
add_action('Finger_Sequence_R',[(1,{}),(9,{'digits':{2:(58,82,64)}}),(17,{'digits':{2:(58,82,64),3:(62,86,68)}}),(25,{'digits':{2:(58,82,64),3:(62,86,68),4:(60,84,68)}}),(33,{'digits':{2:(58,82,64),3:(62,86,68),4:(60,84,68),5:(55,80,64),1:(32,28)},'splay':{1:18}}),(45,{})],45)

# Isolate and release each finger in turn.
keys=[(1,{})]
for i,digit in enumerate((2,3,4,5),start=1):
    pose={'digits':{digit:(52,78,58)}}
    if digit == 4: pose['digits'].update({3:(6,10,6),5:(6,10,6)})
    if digit == 5: pose['digits'].update({4:(6,10,6)})
    keys.extend([(1+i*8,pose),(6+i*8,pose)])
keys.append((48,{}))
add_action('Finger_Isolation_R',keys,48)

# Spread fingers across the palm and bring them back together.
spread_relaxed={2:(5,8,4),3:(5,8,4),4:(5,8,4),5:(5,8,4)}
spread_open={'digits':spread_relaxed,'splay':{2:-8,3:-2,4:2,5:8}}
add_action('Finger_Spread_R',[(1,{}),(10,{'digits':{2:(3,5,3),3:(3,5,3),4:(3,5,3),5:(3,5,3)},'splay':{2:-4,3:-1,4:1,5:4}}),(20,spread_open),(30,spread_open),(42,{})],42)

# Point with index while the other fingers curl into the palm.
add_action('Index_Pointing_R',[(1,{}),(10,{'digits':{3:(28,46,32),4:(30,48,34),5:(28,44,32),1:(16,15)},'splay':{1:12}}),(22,{'digits':{3:(55,82,60),4:(58,84,62),5:(52,78,58),1:(24,22)},'splay':{1:16}}),(34,{'digits':{3:(55,82,60),4:(58,84,62),5:(52,78,58),1:(24,22)},'splay':{1:16}}),(46,{})],46)

# Bring thumb and index together for a pinch.
add_action('Pinch_Grip_R',[(1,{}),(10,{'digits':{1:(22,16),2:(24,34,20)},'splay':{1:18}}),(20,{'digits':{1:(38,28),2:(42,60,40)},'splay':{1:24}}),(30,{'digits':{1:(38,28),2:(42,60,40)},'splay':{1:24}}),(42,{})],42)

# Move the thumb pad across the palm.
add_action('Thumb_Opposition_R',[(1,{}),(10,{'digits':{1:(18,12)},'splay':{1:12}}),(20,{'digits':{1:(34,24)},'splay':{1:22}}),(30,{'digits':{1:(34,24)},'splay':{1:22}}),(42,{})],42)

# Wrist flexion/extension and radial/ulnar deviation with relaxed fingers.
relaxed={2:(8,12,8),3:(8,12,8),4:(8,12,8),5:(8,12,8),1:(8,6)}
add_action('Wrist_Flexion_R',[(1,{'digits':relaxed}),(12,{'wrist':(28,0,0),'digits':{}}),(24,{'wrist':(-22,0,0),'digits':{2:(12,18,12),3:(12,18,12),4:(12,18,12),5:(12,18,12),1:(12,8)}}),(36,{'digits':relaxed})],36)
add_action('Wrist_Deviation_R',[(1,{'digits':relaxed}),(12,{'wrist':(0,0,-12),'digits':relaxed}),(24,{'wrist':(0,0,15),'digits':relaxed}),(36,{'digits':relaxed})],36)

base = bpy.data.actions.get('Movement_Demo')
if base:
    arm.animation_data.action = base
    if base.slots:
        arm.animation_data.action_slot = base.slots[0]
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
bpy.ops.export_scene.gltf(filepath=str(GLB), export_format='GLB', export_animations=True,
    export_animation_mode='ACTIONS', export_nla_strips=False, export_force_sampling=True,
    export_frame_step=1, export_apply=False, export_skins=True, export_materials='EXPORT', export_yup=True)
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from restore_glb_extras import restore_glb_extras
restored = restore_glb_extras(GLB, ROOT / 'blender-source' / 'anatomy-node-extras.json')
print('RESTORED ANATOMY METADATA', restored)
print('CLIPS', sorted(a.name for a in bpy.data.actions))
print('EXPORTED', GLB)
