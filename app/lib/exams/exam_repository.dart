import 'package:supabase_flutter/supabase_flutter.dart';

/// A module the user may open (RLS decides; locked modules come back null).
class ModuleRecord {
  const ModuleRecord({required this.id, required this.isFree, required this.content});
  final String id;
  final bool isFree;
  final Map<String, dynamic> content;
}

class AttemptRecord {
  AttemptRecord.fromJson(Map<String, dynamic> j)
      : id = j['id'] as String,
        moduleId = j['module_id'] as String?,
        status = j['status'] as String,
        startedAt = DateTime.parse(j['started_at'] as String),
        submittedAt = j['submitted_at'] == null ? null : DateTime.parse(j['submitted_at'] as String),
        answers = Map<String, dynamic>.from((j['answers'] as Map?) ?? const {}),
        progress = Map<String, dynamic>.from((j['progress'] as Map?) ?? const {}),
        score = _num(j['score']),
        rawScore = _num(j['raw_score']),
        criteria = j['criteria'] == null ? null : Map<String, dynamic>.from(j['criteria'] as Map),
        feedback = j['feedback'] == null ? null : Map<String, dynamic>.from(j['feedback'] as Map);

  final String id;
  final String? moduleId;
  final String status;
  final DateTime startedAt;
  final DateTime? submittedAt;
  final Map<String, dynamic> answers;

  /// Hören: {"teil": n}, the Teil reached (a reload starts it again).
  final Map<String, dynamic> progress;
  final num? score;
  final num? rawScore;
  final Map<String, dynamic>? criteria;
  final Map<String, dynamic>? feedback;

  bool get inProgress => status == 'in_progress';
  bool get scored => status == 'scored';

  static num? _num(Object? v) => v is num ? v : (v is String ? num.tryParse(v) : null);
}

/// Thrown when web-submit refuses (status + error code from the function).
class SubmitException implements Exception {
  SubmitException(this.status, this.code);
  final int status;
  final String code;
  bool get alreadySubmitted => code == 'already_submitted';
  @override
  String toString() => 'SubmitException($status, $code)';
}

class ExamRepository {
  ExamRepository(this._db);
  final SupabaseClient _db;

  static const _attemptColumns =
      'id, module_id, status, started_at, submitted_at, answers, progress, score, raw_score, criteria, feedback';

  Future<ModuleRecord?> loadModule(String provider, String level, int exam, String module) async {
    final row = await _db
        .from('web_exam_modules')
        .select('id, is_free, content')
        .eq('provider', provider)
        .eq('level', level)
        .eq('exam_number', exam)
        .eq('module', module)
        .maybeSingle();
    if (row == null) return null;
    return ModuleRecord(
      id: row['id'] as String,
      isFree: row['is_free'] == true,
      content: Map<String, dynamic>.from(row['content'] as Map),
    );
  }

  Future<AttemptRecord?> inProgress(String moduleId) async {
    final row = await _db
        .from('web_attempts')
        .select(_attemptColumns)
        .eq('module_id', moduleId)
        .eq('status', 'in_progress')
        .maybeSingle();
    return row == null ? null : AttemptRecord.fromJson(row);
  }

  /// Starts an attempt; if one is already in progress, returns that one.
  Future<AttemptRecord> start(String moduleId) async {
    try {
      final row = await _db.from('web_attempts').insert({'module_id': moduleId}).select(_attemptColumns).single();
      return AttemptRecord.fromJson(row);
    } on PostgrestException catch (e) {
      if (e.code == '23505') {
        final existing = await inProgress(moduleId);
        if (existing != null) return existing;
      }
      rethrow;
    }
  }

  Future<AttemptRecord?> attempt(String id) async {
    final row = await _db.from('web_attempts').select(_attemptColumns).eq('id', id).maybeSingle();
    return row == null ? null : AttemptRecord.fromJson(row);
  }

  Future<AttemptRecord?> latestScored(String moduleId) async {
    final row = await _db
        .from('web_attempts')
        .select(_attemptColumns)
        .eq('module_id', moduleId)
        .eq('status', 'scored')
        .order('submitted_at', ascending: false)
        .limit(1)
        .maybeSingle();
    return row == null ? null : AttemptRecord.fromJson(row);
  }

  Future<void> saveAnswers(String attemptId, Map<String, String> answers) =>
      _db.from('web_attempts').update({'answers': answers}).eq('id', attemptId);

  /// Hören: answers and the Teil reached, in one update (the database keeps
  /// finished Teile unchanged and the Teil moving forward only).
  Future<void> saveHoeren(String attemptId, Map<String, String> answers, int teil) =>
      _db.from('web_attempts').update({'answers': answers, 'progress': {'teil': teil}}).eq('id', attemptId);

  Future<AttemptRecord> submit(String attemptId, Map<String, String> answers) async {
    try {
      final res = await _db.functions.invoke('web-submit', body: {'attempt_id': attemptId, 'answers': answers});
      final data = Map<String, dynamic>.from(res.data as Map);
      return AttemptRecord.fromJson(Map<String, dynamic>.from(data['attempt'] as Map));
    } on FunctionException catch (e) {
      final details = e.details;
      final code = details is Map ? '${details['error']}' : '$details';
      throw SubmitException(e.status, code);
    }
  }

  /// The database clock, to keep the timer independent of the device clock.
  Future<DateTime> serverNow() async {
    final v = await _db.rpc<dynamic>('web_now');
    return DateTime.parse(v as String);
  }
}
