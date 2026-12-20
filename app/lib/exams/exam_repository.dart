import 'package:supabase_flutter/supabase_flutter.dart';

import '../config.dart';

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
        texts = j['texts'] == null ? null : Map<String, dynamic>.from(j['texts'] as Map),
        score = _num(j['score']),
        rawScore = _num(j['raw_score']),
        criteria = j['criteria'] == null ? null : Map<String, dynamic>.from(j['criteria'] as Map),
        feedback = j['feedback'] == null ? null : Map<String, dynamic>.from(j['feedback'] as Map),
        transcript = j['transcript'] == null ? null : Map<String, dynamic>.from(j['transcript'] as Map);

  final String id;
  final String? moduleId;
  final String status;
  final DateTime startedAt;
  final DateTime? submittedAt;
  final Map<String, dynamic> answers;

  /// Hören: {"teil": n}, the Teil reached (a reload starts it again).
  final Map<String, dynamic> progress;

  /// Schreiben: {"1": "...", "2": "..."}.
  final Map<String, dynamic>? texts;
  final num? score;
  final num? rawScore;
  final Map<String, dynamic>? criteria;
  final Map<String, dynamic>? feedback;

  /// Sprechen: topic, start and the turns (written by the Edge Functions).
  final Map<String, dynamic>? transcript;

  bool get inProgress => status == 'in_progress';
  bool get scored => status == 'scored';

  /// Submitted, the AI evaluation is running (or failed: [evaluationError]).
  bool get evaluating => status == 'submitted';
  String? get evaluationError => criteria?['evaluationError'] as String?;

  /// Handed in when today's evaluations were used up: the texts wait to be scored.
  bool get quotaHeld => evaluationError == 'quota_exceeded';

  static num? _num(Object? v) => v is num ? v : (v is String ? num.tryParse(v) : null);
}

/// Thrown when web-submit refuses (status + error code from the function).
class SubmitException implements Exception {
  SubmitException(this.status, this.code, {this.limit, this.resetsAt, this.plan});
  final int status;
  final String code;

  /// Daily limit, when [code] is 'quota_exceeded'.
  final int? limit;

  /// When the daily quota starts again (midnight UTC+1), with 'quota_exceeded'.
  final DateTime? resetsAt;

  /// The user's plan ('weekly', 'monthly') or null (no plan), with 'quota_exceeded'.
  final String? plan;
  bool get alreadySubmitted => code == 'already_submitted';
  bool get quotaExceeded => code == 'quota_exceeded';
  @override
  String toString() => 'SubmitException($status, $code)';
}

class ExamRepository {
  ExamRepository(this._db);
  final SupabaseClient _db;

  static const _attemptColumns =
      'id, module_id, status, started_at, submitted_at, answers, progress, texts, score, raw_score, criteria, feedback, transcript';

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

  /// Deletes the user's unfinished attempts (no resume, as in the mobile
  /// app); handed-in attempts stay.
  Future<void> abandonUnfinished() => _db.rpc('web_abandon_attempts');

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

  /// The newest submitted or scored attempt of a module.
  Future<AttemptRecord?> latestFinished(String moduleId) async {
    final row = await _db
        .from('web_attempts')
        .select(_attemptColumns)
        .eq('module_id', moduleId)
        .inFilter('status', ['submitted', 'scored'])
        .order('submitted_at', ascending: false)
        .limit(1)
        .maybeSingle();
    return row == null ? null : AttemptRecord.fromJson(row);
  }

  /// The texts of the newest Schreiben attempt of [moduleId] that is still
  /// waiting for its evaluation because the daily limit was reached, or null.
  Future<Map<String, String>?> heldTexts(String moduleId) async {
    final row = await _db
        .from('web_attempts')
        .select('texts')
        .eq('module_id', moduleId)
        .eq('status', 'submitted')
        .eq('criteria->>evaluationError', 'quota_exceeded')
        .order('submitted_at', ascending: false)
        .limit(1)
        .maybeSingle();
    final t = row?['texts'];
    if (t is! Map) return null;
    final out = {for (final e in t.entries) '${e.key}': '${e.value ?? ''}'};
    return out.values.any((v) => v.trim().isNotEmpty) ? out : null;
  }

  Future<void> saveTexts(String attemptId, Map<String, String> texts) =>
      _db.from('web_attempts').update({'texts': texts}).eq('id', attemptId);

  /// Schreiben: hands in the texts; the evaluation follows on the server.
  /// Throws [SubmitException] ('quota_exceeded' with the daily limit, …).
  Future<AttemptRecord> submitSchreiben(String attemptId, Map<String, String> texts, {bool retry = false, String? task}) async {
    try {
      final res = await _db.functions.invoke('web-submit', body: {
        'attempt_id': attemptId,
        if (!retry) 'texts': texts,
        if (retry) 'retry': true,
        // telc: the task the candidate chose (A or B).
        if (task != null) 'answers': {'task': task},
      });
      final data = Map<String, dynamic>.from(res.data as Map);
      return AttemptRecord.fromJson(Map<String, dynamic>.from(data['attempt'] as Map));
    } on FunctionException catch (e) {
      final details = e.details;
      final code = details is Map ? '${details['error']}' : '$details';
      throw SubmitException(e.status, code,
          limit: details is Map ? (details['limit'] as num?)?.toInt() : null,
          resetsAt: details is Map ? DateTime.tryParse('${details['resets_at']}') : null,
          plan: details is Map && details['plan'] is String ? details['plan'] as String : null);
    }
  }

  // ---------------------------------------------------------------- Sprechen

  /// Base URL of the Edge Functions and the headers of the signed-in user
  /// (for requests the browser makes itself: recordings, audio).
  String get functionsBase => '${AppConfig.supabaseUrl}/functions/v1';
  Map<String, String> get authHeaders => {
        'Authorization': 'Bearer ${_db.auth.currentSession?.accessToken ?? ''}',
        'apikey': AppConfig.supabaseKey,
      };

  /// Calls an Edge Function with JSON; throws [SubmitException] on an error.
  Future<Map<String, dynamic>> invoke(String fn, Map<String, dynamic> body) async {
    try {
      final res = await _db.functions.invoke(fn, body: body);
      return Map<String, dynamic>.from((res.data as Map?) ?? const {});
    } on FunctionException catch (e) {
      final details = e.details;
      final code = details is Map ? '${details['error']}' : '$details';
      throw SubmitException(e.status, code,
          limit: details is Map ? (details['limit'] as num?)?.toInt() : null,
          resetsAt: details is Map ? DateTime.tryParse('${details['resets_at']}') : null,
          plan: details is Map && details['plan'] is String ? details['plan'] as String : null);
    }
  }

  /// Today's use and limits ({evaluations: {used, limit}, speaking_sessions: …,
  /// plan, resets_at}); the day starts at midnight UTC+1, as in the mobile app.
  Future<Map<String, dynamic>> myUsage() async {
    final v = await _db.rpc<dynamic>('web_my_usage');
    return Map<String, dynamic>.from(v as Map);
  }

  /// The user's passes that have not ended yet (web_passes, own rows),
  /// soonest first: [{plan, starts_at, ends_at}].
  Future<List<Map<String, dynamic>>> myPasses() async {
    final rows = await _db
        .from('web_passes')
        .select('plan, starts_at, ends_at')
        .isFilter('revoked_at', null)
        .gt('ends_at', DateTime.now().toUtc().toIso8601String())
        .order('ends_at');
    return List<Map<String, dynamic>>.from(rows);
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
