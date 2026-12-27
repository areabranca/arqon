# frozen_string_literal: true

require 'json'
require 'base64'
require 'digest/sha2'
require_relative '../../../dist/sketchup/stage/arqon/builder'
require_relative '../../../dist/sketchup/stage/arqon/exporter'

module Sketchup
  Point = Struct.new(:xyz) do
    def transform(offset)
      xyz.zip(offset).map { |a, b| (a + b) / 25.4 }
    end
  end
  Vertex = Struct.new(:position)
  Edge = Struct.new(:faces)
  Face = Struct.new(:vertices) do
    def outer_loop = self
    def loops = [self]
  end
  Group = Struct.new(:entities, :persistent_id, :metadata, :transformation) do
    def attribute_dictionary(name) = metadata[name]
    def get_attribute(dict, key, fallback = nil) = metadata.fetch(dict, {}).fetch(key, fallback)
    def set_attribute(dict, key, value)
      metadata[dict] ||= {}
      metadata[dict][key] = value
    end
    def locked? = false
    def definition = self
    def delete_attribute(key) = metadata.delete(key)
  end
  ComponentInstance = Class.new(Group)
  class << self
    attr_accessor :active_model
  end
end

module UI
  class << self
    attr_accessor :path, :values
    def inputbox(*) = values
    def savepanel(*) = path
    def messagebox(text) = raise(text)
  end
end

Model = Struct.new(:entities, :selection, :active_path) do
  def start_operation(*) = true
  def commit_operation = true
  def abort_operation = true
end
exporter = Areabranca::Arqon::Exporter
model = Sketchup.active_model = Model.new([])
sample = JSON.parse(File.read('packages/bridge/demo.json'))
sample['elements'].each do |row|
  dims = row['max'].zip(row['min']).map { |hi, lo| [0, hi - lo].uniq }
  verts = dims.first.product(*dims.drop(1)).map { |xyz| Sketchup::Vertex.new(Sketchup::Point.new(xyz)) }
  room = row['kind'] == 'room'
  faces = if room
            [Sketchup::Face.new(verts)]
          else
            dims.each_index.flat_map do |axis|
              dims[axis].map { |v| Sketchup::Face.new(verts.select { |vert| vert.position.xyz[axis] == v }) }
            end
          end
  edges = Array.new(room ? 4 : 12) { Sketchup::Edge.new(faces.first(room ? 1 : 2)) }
  type = room ? Sketchup::Group : Sketchup::ComponentInstance
  entity = type.new(faces + edges, row['externalId'].to_i, {}, row['min'].dup)
  model.entities << entity
  model.selection = [entity]
  UI.values = exporter::FIELDS.map { |key| row[key] }
  exporter.classify
end
model.entities << Object.new
json = exporter.snapshot(model, 'Demo')
parsed = JSON.parse(json)
raise 'omission count' unless parsed['ignored'] == 1
parsed['elements'].zip(sample['elements']).each do |actual, expected|
  raise 'world coordinates or metadata' unless actual.slice(*expected.keys) == expected
end
File.write('dist/sketchup/export.json', json)
entity = model.entities.first
entity.transformation[0] += 5
raise 'stale review' if json == exporter.snapshot(model, 'Demo')
entity.entities.pop
begin
  exporter.snapshot(model, 'Demo')
  raise 'incomplete shape accepted'
rescue RuntimeError => e
  raise unless e.message.include?('six-face')
end
model.selection = [entity]
exporter.clear
raise 'did not clear' if entity.attribute_dictionary(exporter::CLASSIFIED)
original = File.binread('examples/courtyard.arq')
entity.set_attribute('Areabranca.Arqon.Original','source',Base64.strict_encode64(original))
entity.set_attribute(Areabranca::Arqon::DICTIONARY,'source_sha256',Digest::SHA256.hexdigest(original))
UI.path = 'dist/sketchup/recovered-test.arq'
File.delete(UI.path) if File.exist?(UI.path)
exporter.recover
raise 'source recovery' unless File.binread(UI.path) == original
begin
  exporter.save('Test','changed')
  raise 'overwrite accepted'
rescue RuntimeError => e
  raise unless e.message.include?('already exists')
end
raise 'changed existing project' unless File.binread(UI.path) == original
puts 'Ruby classification, world transforms, omissions, edits, shape checks, removal and file recovery passed'

# A changed model must block writing the already reviewed candidate.
module UI
  class HtmlDialog
    STYLE_DIALOG = 0
    attr_reader :handlers
    def initialize(*) = @handlers = {}
    def set_file(path) = File.size(path)
    def add_action_callback(name, &block) = handlers[name] = block
    def set_on_closed(&block) = @closed = block
    def show = nil
    def close = @closed.call
  end
end
UI.values = ['Sample']
UI.path = 'dist/sketchup/stale.arq'
File.delete(UI.path) if File.exist?(UI.path)
exporter.review
dialog = exporter.instance_variable_get(:@dialog)
model.entities[1].transformation[0] += 10
begin
  dialog.handlers['save'].call(nil,File.binread('dist/bridge/demo.arq'))
  raise 'stale source saved'
rescue RuntimeError => e
  raise unless e.message.include?('Model changed') && !File.exist?(UI.path)
end
puts 'Stale preview blocked before writing'
