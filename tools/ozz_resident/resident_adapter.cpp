#include <godot_cpp/classes/file_access.hpp>
#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/classes/skeleton3d.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/godot.hpp>
#include <ozz/animation/runtime/animation.h>
#include <ozz/animation/runtime/sampling_job.h>
#include <ozz/animation/runtime/skeleton.h>
#include <ozz/base/io/archive.h>
#include <ozz/base/io/stream.h>
#include <ozz/base/maths/soa_transform.h>
#include <cmath>
#include <memory>
#include <vector>

using namespace godot;
namespace oa = ozz::animation;
class OzzResidentPlayback : public RefCounted {
 GDCLASS(OzzResidentPlayback, RefCounted);
 struct Actor {
   uint64_t owner{};
   oa::SamplingJob::Context context;
   std::vector<ozz::math::SoaTransform> locals;
   std::vector<int> binding;
   explicit Actor(int joints) : context(joints), locals((joints+3)/4) {}
 };
 oa::Skeleton skeleton;
 std::vector<std::unique_ptr<oa::Animation>> clips;
 std::vector<std::unique_ptr<Actor>> actors;
 template<typename Value> static bool read_archive(const String& path, Value& out) {
   const auto bytes=FileAccess::get_file_as_bytes(path);
   if(bytes.is_empty())return false;
   ozz::io::MemoryStream memory;
   memory.Write(bytes.ptr(),bytes.size());
   memory.Seek(0,ozz::io::Stream::kSet);
   ozz::io::IArchive reader(&memory);
   if(!reader.TestTag<Value>())return false;
   reader>>out;
   return true;
 }
 static void apply_to_rig(Actor& actor, Skeleton3D& rig) {
   int joint=0;
   for(const auto& soa:actor.locals) {
     float px[4],py[4],pz[4],qx[4],qy[4],qz[4],qw[4],sx[4],sy[4],sz[4];
     using ozz::math::StorePtrU;
     StorePtrU(soa.translation.x,px); StorePtrU(soa.translation.y,py); StorePtrU(soa.translation.z,pz);
     StorePtrU(soa.rotation.x,qx); StorePtrU(soa.rotation.y,qy); StorePtrU(soa.rotation.z,qz); StorePtrU(soa.rotation.w,qw);
     StorePtrU(soa.scale.x,sx); StorePtrU(soa.scale.y,sy); StorePtrU(soa.scale.z,sz);
     for(int i=0; i<4 && joint<int(actor.binding.size()); ++i,++joint) {
       const Quaternion rotation(qx[i],qy[i],qz[i],qw[i]);
       rig.set_bone_pose(actor.binding[joint],Transform3D(Basis(rotation.normalized(),Vector3(sx[i],sy[i],sz[i])),Vector3(px[i],py[i],pz[i])));
     }
   }
 }
 protected:
 static void _bind_methods() {
   ClassDB::bind_method(D_METHOD("configure","skeleton_path","clip_paths"), &OzzResidentPlayback::configure);
   ClassDB::bind_method(D_METHOD("add_actor","rig"), &OzzResidentPlayback::add_actor);
   ClassDB::bind_method(D_METHOD("sample","clip","ratio","phase_step","apply"), &OzzResidentPlayback::sample);
   ClassDB::bind_method(D_METHOD("duration","clip"), &OzzResidentPlayback::duration);
 }
 public:
 bool configure(const String& skeleton_path,const PackedStringArray& paths) {
   oa::Skeleton next;
   if(paths.is_empty() || !read_archive(skeleton_path,next) || next.num_joints()==0)return false;
   std::vector<std::unique_ptr<oa::Animation>> next_clips;
   for(int i=0;i<paths.size();++i) {
     auto clip=std::make_unique<oa::Animation>();
     if(!read_archive(paths[i],*clip) || clip->num_tracks()!=next.num_joints())return false;
     next_clips.push_back(std::move(clip));
   }
   actors.clear();clips=std::move(next_clips);skeleton=std::move(next);
   return true;
 }
 bool add_actor(Skeleton3D* rig) {
   if(!rig || skeleton.num_joints()!=rig->get_bone_count())return false;
   auto actor=std::make_unique<Actor>(skeleton.num_joints());
   for(const auto* name:skeleton.joint_names()) {
     const int bone=rig->find_bone(StringName(name));
     if(bone<0)return false;
     actor->binding.push_back(bone);
   }
   actor->owner=rig->get_instance_id();
   actors.push_back(std::move(actor));
   return true;
 }
 double duration(int clip) const {
   return clip>=0 && clip<int(clips.size()) ? clips[clip]->duration():0.;
 }
 bool sample(int clip,double ratio,double phase_step,bool apply) {
   if(clip<0 || clip>=int(clips.size()) || !std::isfinite(ratio) || !std::isfinite(phase_step))return false;
   for(auto& actor:actors) {
     auto* rig=Object::cast_to<Skeleton3D>(ObjectDB::get_instance(actor->owner));
     if(!rig)return false;
     oa::SamplingJob job;
     job.animation=clips[clip].get();
     job.context=&actor->context;
     job.ratio=ratio-std::floor(ratio);
     job.output=ozz::span<ozz::math::SoaTransform>(actor->locals.data(),actor->locals.size());
     if(!job.Run())return false;
     if(apply)apply_to_rig(*actor,*rig);
     ratio+=phase_step;
   }
   return true;
 }
};
static void init(ModuleInitializationLevel level) {
 if(level==MODULE_INITIALIZATION_LEVEL_SCENE)ClassDB::register_class<OzzResidentPlayback>();
}
static void terminate(ModuleInitializationLevel){}
extern "C" GDExtensionBool GDE_EXPORT kerala_ozz_init(GDExtensionInterfaceGetProcAddress get_proc,GDExtensionClassLibraryPtr library,GDExtensionInitialization* initialization) {
 GDExtensionBinding::InitObject entry(get_proc,library,initialization);
 entry.register_initializer(init);entry.register_terminator(terminate);entry.set_minimum_library_initialization_level(MODULE_INITIALIZATION_LEVEL_SCENE);
 return entry.init();
}
