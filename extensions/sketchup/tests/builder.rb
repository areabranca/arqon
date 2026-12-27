# frozen_string_literal: true

# Exercise the packaged Ruby builder against a recording host, without a desktop session.
require 'json'
require_relative '../../../dist/sketchup/stage/arqon/builder'

module Geom
  Point3d = Struct.new(:x, :y, :z)
  class BoundingBox
    def add(point)
      @min = @min ? @min.zip(point.to_a).map(&:min) : point.to_a
    end

    def min
      Point3d.new(*@min)
    end
  end
  class PolygonMesh
    attr_reader :points, :faces
    def initialize(*)
      @points = []
      @faces = []
    end

    def add_point(point)
      @points << point
      @points.length
    end

    def add_polygon(ids)
      raise 'bad index' unless ids.all? { |i| i.between?(1, @points.length) }
      @faces << ids
    end
  end
  class Transformation
    def self.translation(values)
      values
    end
  end
end

module Sketchup
  Color = Struct.new(:r, :g, :b)
  Edge = Class.new
end

class Entities < Array
  def add_group
    group = Group.new
    self << group
    group
  end

  def add_faces_from_mesh(mesh, flags, front, back)
    raise 'material' unless front == back && flags == 0
    self << mesh
    mesh.faces.length
  end

  def add_edges(*points)
    raise 'open space' unless points.first == points.last
    self << points
  end
end

class Group
  attr_accessor :name, :layer, :transformation, :definition
  attr_reader :attributes, :entities
  def initialize
    @attributes = {}
    @entities = Entities.new
  end

  def to_component
    @definition = Struct.new(:name).new
    self
  end

  def set_attribute(dict, key, value)
    raise 'bad dictionary' unless dict == Areabranca::Arqon::DICTIONARY
    @attributes[key] = value
  end
end

class Table < Hash
  Record = Struct.new(:name, :color, :alpha, :visible)
  def add(name)
    self[name] = Record.new(name, nil, nil, true)
  end
end

class Model
  attr_accessor :active_path
  attr_reader :entities, :operations, :layers, :materials
  def initialize
    @entities = Entities.new
    @operations = []
    @layers = Table.new
    @materials = Table.new
  end

  def start_operation(*)
    @operations << :start
  end

  def commit_operation
    @operations << :commit
  end

  def abort_operation
    @operations << :abort
  end
end

files = Dir['dist/sketchup/fixtures/*.json']
raise 'missing fixtures' unless files.size == 6
files.each do |file|
  model = Model.new
  data = JSON.parse(File.read(file))
  root = Areabranca::Arqon::Builder.new(model, 'test').import(data)
  raise 'building' unless root.name == data['building']
  raise 'transaction' unless model.operations == %i[start commit]
  root.entities.zip(data['floors']).each do |storey, floor|
    raise 'units' unless (storey.transformation[2] * 0.0254 - floor['elevation']).abs < 1e-8
    raise 'elements' unless storey.entities.size == floor['items'].size
    storey.entities.zip(floor['items']).each do |entity, item|
      raise 'identity' unless entity.attributes['id'] == item['key'] && entity.attributes['source_sha256'] == 'test'
      raise 'component' unless !!entity.definition == %w[window door].include?(item['kind'])
      raise 'visibility' unless entity.layer.visible == (item['tag'] != 'Spaces')
      next unless item['parts'].length == 1

      vertex = entity.entities.first.points.first
      raise 'coordinates' unless vertex.to_a.zip(item['parts'][0]['vertices'].first).all? { |a, b| (a * 0.0254 - b).abs < 1e-8 }
    end
  end
end

model = Model.new
invalid = JSON.parse(File.read('dist/sketchup/fixtures/courtyard.arq.json'))
invalid['colors'].clear
begin
  Areabranca::Arqon::Builder.new(model, 'test').import(invalid)
  raise 'missing rollback'
rescue KeyError
  raise 'rollback failure' unless model.operations == %i[start abort]
end
puts 'Ruby recording host passed six imports, metric coordinates, tags, identities, components and rollback'
